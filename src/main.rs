mod access_log;
mod admin;
mod auth;
mod error;
mod files;
mod security;
mod settings;
mod state;
mod zip_download;

use access_log::AccessLog;
use axum::{
    extract::DefaultBodyLimit,
    middleware,
    routing::{get, post, put},
    Router,
};
use settings::{resolve_settings_path, AppSettings};
use sha2::{Digest, Sha256};
use state::AppState;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};
use tower_http::{services::ServeDir, trace::TraceLayer};

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .init();

    let root_env = std::env::var("ROOT_DIR").unwrap_or_else(|_| "/data".to_string());
    let root = std::fs::canonicalize(&root_env).unwrap_or_else(|e| {
        panic!(
            "Nie można uzyskać dostępu do ROOT_DIR ('{root_env}'): {e}. Czy wolumen jest zamontowany?"
        )
    });

    let password = std::env::var("APP_PASSWORD")
        .expect("Zmienna środowiskowa APP_PASSWORD musi być ustawiona (hasło do widoku Administratora — zobacz plik .env).");
    if password.trim().is_empty() {
        panic!("APP_PASSWORD nie może być puste.");
    }
    if password.len() < 8 {
        tracing::warn!(
            "APP_PASSWORD jest krótsze niż 8 znaków — rozważ silniejsze hasło administratora."
        );
    }
    let password_hash: [u8; 32] = Sha256::digest(password.as_bytes()).into();
    drop(password);

    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(8080);

    let log_dir = PathBuf::from(std::env::var("LOG_DIR").unwrap_or_else(|_| "/app/logs".to_string()));
    let config_dir =
        PathBuf::from(std::env::var("CONFIG_DIR").unwrap_or_else(|_| "/app/config".to_string()));
    let static_dir =
        std::env::var("STATIC_DIR").unwrap_or_else(|_| "/app/static".to_string());

    let log_path = log_dir.join("access.log");
    let access_log = match AccessLog::start(log_path.clone()).await {
        Ok(logger) => {
            tracing::info!("Log dostępu: {}", log_path.display());
            logger
        }
        Err(e) => {
            tracing::warn!(
                "Nie można otworzyć pliku logu dostępu w {} ({e}) — logowanie dostępu jest wyłączone, \
                 ale serwer działa dalej",
                log_path.display()
            );
            AccessLog::disabled()
        }
    };

    let settings_path = resolve_settings_path(&config_dir, &log_dir);
    let initial_settings = AppSettings::load_or_default(&settings_path);
    tracing::info!(
        "Plik ustawień: {} (max_upload={} MB, duplikaty={:?}, goście_upload={})",
        settings_path.display(),
        initial_settings.max_upload_mb,
        initial_settings.duplicate_policy,
        initial_settings.allow_guest_upload
    );

    let state = AppState {
        root: root.clone(),
        password_hash,
        sessions: Default::default(),
        login_attempts: Default::default(),
        settings: Arc::new(RwLock::new(initial_settings)),
        settings_path,
        log_path,
        access_log,
        upload_finalize_lock: Arc::new(tokio::sync::Mutex::new(())),
        started_at: Instant::now(),
    };

    spawn_cleanup_task(state.clone());

    // Upload route has Axum's default 2 MB body limit disabled so streaming
    // upload_handler enforces the dynamic `max_upload_mb` setting directly and
    // returns structured verbose JSON errors when exceeded.
    let upload_route = Router::new()
        .route("/api/upload", post(files::upload_handler))
        .layer(DefaultBodyLimit::disable());

    // Regular LAN access: NO password required for browsing, downloading,
    // uploading, and creating folders (subject to admin settings).
    let public_api = Router::new()
        .route("/api/config", get(admin::public_config_handler))
        .route("/api/session", get(auth::session_check_handler))
        .route("/api/login", post(auth::login_handler))
        .route("/api/list", get(files::list_handler))
        .route("/api/download", get(files::download_handler))
        .route("/api/download-zip", get(files::download_zip_handler))
        .route("/api/mkdir", post(files::mkdir_handler))
        .merge(upload_route);

    // Administrator-only routes: password-protected session required.
    let admin_api = Router::new()
        .route("/api/logout", post(auth::logout_handler))
        .route("/api/delete", post(files::delete_handler))
        .route("/api/delete-batch", post(files::delete_batch_handler))
        .route("/api/rename", post(files::rename_handler))
        .route("/api/admin/settings", get(admin::get_settings_handler))
        .route("/api/admin/settings", put(admin::update_settings_handler))
        .route("/api/admin/settings/reset", post(admin::reset_settings_handler))
        .route("/api/admin/status", get(admin::status_handler))
        .route("/api/admin/logs", get(admin::logs_handler))
        .route("/api/admin/logs/clear", post(admin::clear_logs_handler))
        .route(
            "/api/admin/sessions/revoke-all",
            post(admin::revoke_other_sessions_handler),
        )
        .route(
            "/api/admin/lockouts/clear",
            post(admin::clear_lockouts_handler),
        )
        .route_layer(middleware::from_fn_with_state(
            state.clone(),
            auth::admin_middleware,
        ));

    let app = Router::new()
        .merge(admin_api)
        .merge(public_api)
        .fallback_service(ServeDir::new(&static_dir))
        .layer(middleware::from_fn(security::security_headers))
        .layer(TraceLayer::new_for_http())
        .with_state(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    tracing::info!(
        "Serwer plików nasłuchuje na {addr}, udostępnia folder: {} (dostęp zwykły bez hasła, panel admina na hasło)",
        root.display()
    );

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .unwrap_or_else(|e| panic!("Nie można nasłuchiwać na {addr}: {e}"));

    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_signal())
    .await
    .unwrap();
}

async fn shutdown_signal() {
    let ctrl_c = async {
        tokio::signal::ctrl_c()
            .await
            .expect("nie udało się zainstalować obsługi Ctrl+C");
    };

    #[cfg(unix)]
    let terminate = async {
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("nie udało się zainstalować obsługi SIGTERM")
            .recv()
            .await;
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    tracing::info!("Otrzymano sygnał zamknięcia, kończę pracę...");
}

fn spawn_cleanup_task(state: AppState) {
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(10 * 60));
        loop {
            interval.tick().await;
            let now = Instant::now();
            state
                .sessions
                .write()
                .unwrap()
                .retain(|_, s| s.expires_at > now);
            state
                .login_attempts
                .lock()
                .unwrap()
                .retain(|_, a| a.locked_until.map(|l| l > now).unwrap_or(true));
            sweep_stale_zip_temp_files().await;
        }
    });
}

async fn sweep_stale_zip_temp_files() {
    let temp_dir = std::env::temp_dir();
    let max_age = Duration::from_secs(15 * 60);
    let Ok(mut entries) = tokio::fs::read_dir(&temp_dir).await else {
        return;
    };
    while let Ok(Some(entry)) = entries.next_entry().await {
        let name = entry.file_name();
        let Some(name) = name.to_str() else { continue };
        if !name.starts_with(zip_download::TEMP_PREFIX) {
            continue;
        }
        let Ok(meta) = entry.metadata().await else {
            continue;
        };
        let is_stale = meta
            .modified()
            .ok()
            .and_then(|m| m.elapsed().ok())
            .map(|age| age > max_age)
            .unwrap_or(false);
        if is_stale {
            let _ = tokio::fs::remove_file(entry.path()).await;
        }
    }
}
