use crate::access_log::AccessEntry;
use crate::auth;
use crate::error::AppError;
use crate::settings::AppSettings;
use crate::state::AppState;
use axum::{
    extract::{ConnectInfo, Query, State},
    http::HeaderMap,
    response::Json,
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::net::SocketAddr;
use std::path::Path;
use std::time::Instant;

/// Public configuration endpoint available to all users (no password required).
/// Exposes non-sensitive settings so the browser can adapt UI controls and
/// perform pre-flight upload validation before sending data over Wi-Fi.
pub async fn public_config_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Json<serde_json::Value> {
    let s = state.settings.read().unwrap().clone();
    let is_admin = auth::is_admin(&state, &headers);
    Json(json!({
        "is_admin": is_admin,
        "server_name": s.server_name,
        "lan_url": s.lan_url,
        "max_upload_mb": s.max_upload_mb,
        "max_zip_mb": s.max_zip_mb,
        "duplicate_policy": s.duplicate_policy,
        "upload_concurrency": s.upload_concurrency,
        "upload_retries": s.upload_retries,
        "ignore_system_files": s.ignore_system_files,
        "sanitize_windows_names": s.sanitize_windows_names,
        "allow_guest_upload": s.allow_guest_upload,
        "allow_guest_mkdir": s.allow_guest_mkdir,
        "allow_zip_download": s.allow_zip_download,
        "allowed_extensions": s.allowed_extensions,
        "blocked_extensions": s.blocked_extensions,
        "default_sort": s.default_sort,
        "default_view": s.default_view,
        "verbose_errors": s.verbose_errors,
    }))
}

pub async fn get_settings_handler(State(state): State<AppState>) -> Json<serde_json::Value> {
    let s = state.settings.read().unwrap().clone();
    Json(json!({
        "settings": s,
        "settings_file": state.settings_path.display().to_string(),
    }))
}

pub async fn update_settings_handler(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    Json(mut incoming): Json<AppSettings>,
) -> Result<Json<serde_json::Value>, AppError> {
    incoming.normalize_and_validate()?;

    {
        let mut guard = state.settings.write().unwrap();
        *guard = incoming.clone();
    }

    let mut persistence_warning: Option<String> = None;
    if let Err(e) = incoming.save_to(&state.settings_path) {
        let warn = format!(
            "Ustawienia zostały zastosowane w pamięci RAM, ale nie udało się zapisać pliku {}: {e}. Po restarcie kontenera wrócą do domyślnych.",
            state.settings_path.display()
        );
        tracing::warn!("{warn}");
        persistence_warning = Some(warn);
    }

    state.access_log.record(
        AccessEntry::new(addr.ip(), "admin_settings", "ok")
            .detail(format!(
                "max_upload_mb={} duplicate={:?} guest_upload={} concurrency={}",
                incoming.max_upload_mb,
                incoming.duplicate_policy,
                incoming.allow_guest_upload,
                incoming.upload_concurrency
            )),
    );

    Ok(Json(json!({
        "ok": true,
        "settings": incoming,
        "warning": persistence_warning,
    })))
}

pub async fn reset_settings_handler(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
) -> Result<Json<serde_json::Value>, AppError> {
    let defaults = AppSettings::from_env_defaults();
    {
        let mut guard = state.settings.write().unwrap();
        *guard = defaults.clone();
    }
    let mut persistence_warning: Option<String> = None;
    if let Err(e) = defaults.save_to(&state.settings_path) {
        persistence_warning = Some(format!(
            "Przywrócono ustawienia w pamięci, ale zapis do {} nie powiódł się: {e}",
            state.settings_path.display()
        ));
    }
    state
        .access_log
        .record(AccessEntry::new(addr.ip(), "admin_settings_reset", "ok"));
    Ok(Json(json!({
        "ok": true,
        "settings": defaults,
        "warning": persistence_warning,
    })))
}

#[derive(Serialize)]
struct DiskStats {
    total_bytes: u64,
    used_bytes: u64,
    available_bytes: u64,
}

#[cfg(unix)]
fn probe_disk_stats(path: &Path) -> Option<DiskStats> {
    let output = std::process::Command::new("df")
        .args(["-B1", "-P"])
        .arg(path)
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    let data_line = stdout.lines().nth(1)?;
    let cols: Vec<&str> = data_line.split_whitespace().collect();
    if cols.len() < 4 {
        return None;
    }
    let total_bytes = cols[1].parse::<u64>().ok()?;
    let used_bytes = cols[2].parse::<u64>().ok()?;
    let available_bytes = cols[3].parse::<u64>().ok()?;
    Some(DiskStats {
        total_bytes,
        used_bytes,
        available_bytes,
    })
}

#[cfg(not(unix))]
fn probe_disk_stats(_path: &Path) -> Option<DiskStats> {
    None
}

pub async fn status_handler(State(state): State<AppState>) -> Json<serde_json::Value> {
    let now = Instant::now();
    let uptime_secs = now.saturating_duration_since(state.started_at).as_secs();

    let active_sessions: Vec<serde_json::Value> = {
        let sessions = state.sessions.read().unwrap();
        sessions
            .values()
            .filter(|s| s.expires_at > now)
            .map(|s| {
                json!({
                    "ip": s.created_ip.to_string(),
                    "expires_in_secs": s.expires_at.saturating_duration_since(now).as_secs(),
                })
            })
            .collect()
    };

    let locked_ips: Vec<serde_json::Value> = {
        let attempts = state.login_attempts.lock().unwrap();
        attempts
            .iter()
            .filter_map(|(ip, a)| {
                let until = a.locked_until?;
                if until > now {
                    Some(json!({
                        "ip": ip.to_string(),
                        "remaining_secs": until.saturating_duration_since(now).as_secs(),
                        "failed_count": a.count,
                    }))
                } else {
                    None
                }
            })
            .collect()
    };

    let root_for_df = state.root.clone();
    let disk = tokio::task::spawn_blocking(move || probe_disk_stats(&root_for_df))
        .await
        .ok()
        .flatten();

    let log_size_bytes = tokio::fs::metadata(&state.log_path)
        .await
        .map(|m| m.len())
        .unwrap_or(0);

    Json(json!({
        "version": env!("CARGO_PKG_VERSION"),
        "uptime_secs": uptime_secs,
        "root_dir": state.root.display().to_string(),
        "settings_file": state.settings_path.display().to_string(),
        "log_file": state.log_path.display().to_string(),
        "log_size_bytes": log_size_bytes,
        "disk": disk,
        "active_sessions": active_sessions,
        "locked_ips": locked_ips,
    }))
}

#[derive(Deserialize)]
pub struct LogsQuery {
    #[serde(default)]
    limit: Option<usize>,
    #[serde(default)]
    filter: Option<String>,
    #[serde(default)]
    q: Option<String>,
}

pub async fn logs_handler(
    State(state): State<AppState>,
    Query(params): Query<LogsQuery>,
) -> Result<Json<serde_json::Value>, AppError> {
    let limit = params.limit.unwrap_or(200).clamp(1, 1000);
    let filter = params.filter.unwrap_or_default().to_ascii_lowercase();
    let search = params.q.unwrap_or_default().trim().to_ascii_lowercase();

    let content = match tokio::fs::read_to_string(&state.log_path).await {
        Ok(c) => c,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => String::new(),
        Err(e) => {
            return Err(AppError::from_io(
                &format!("odczyt pliku logów {}", state.log_path.display()),
                e,
            ))
        }
    };

    let mut lines: Vec<String> = content
        .lines()
        .rev()
        .filter(|line| {
            let lower = line.to_ascii_lowercase();
            let category_ok = match filter.as_str() {
                "" | "all" => true,
                "errors" => {
                    !lower.contains("status=ok") && !lower.contains("status=skipped_duplicate")
                }
                "upload" => lower.contains("action=upload"),
                "delete" => lower.contains("action=delete"),
                "admin" => {
                    lower.contains("action=admin")
                        || lower.contains("action=login")
                        || lower.contains("action=delete")
                        || lower.contains("action=rename")
                }
                other => lower.contains(other),
            };
            if !category_ok {
                return false;
            }
            if search.is_empty() {
                true
            } else {
                lower.contains(&search)
            }
        })
        .take(limit)
        .map(|s| s.to_string())
        .collect();

    // Already newest-first from `.rev()`
    let total_lines = content.lines().count();
    lines.shrink_to_fit();

    Ok(Json(json!({
        "lines": lines,
        "total_lines": total_lines,
        "log_file": state.log_path.display().to_string(),
    })))
}

pub async fn clear_logs_handler(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
) -> Result<Json<serde_json::Value>, AppError> {
    tokio::fs::OpenOptions::new()
        .write(true)
        .truncate(true)
        .create(true)
        .open(&state.log_path)
        .await
        .map_err(|e| {
            AppError::from_io(
                &format!("wyczyszczenie pliku logów {}", state.log_path.display()),
                e,
            )
        })?;

    state
        .access_log
        .record(AccessEntry::new(addr.ip(), "admin_logs_clear", "ok"));
    Ok(Json(json!({ "ok": true })))
}

pub async fn revoke_other_sessions_handler(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> Json<serde_json::Value> {
    let current = auth::session_token_from_headers(&headers);
    let removed = {
        let mut sessions = state.sessions.write().unwrap();
        let before = sessions.len();
        sessions.retain(|token, _| Some(token.as_str()) == current.as_deref());
        before.saturating_sub(sessions.len())
    };
    state.access_log.record(
        AccessEntry::new(addr.ip(), "admin_sessions_revoke", "ok")
            .detail(format!("wylogowano {removed} innych sesji")),
    );
    Json(json!({ "ok": true, "removed": removed }))
}

pub async fn clear_lockouts_handler(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
) -> Json<serde_json::Value> {
    let cleared = {
        let mut attempts = state.login_attempts.lock().unwrap();
        let count = attempts.len();
        attempts.clear();
        count
    };
    state.access_log.record(
        AccessEntry::new(addr.ip(), "admin_lockouts_clear", "ok")
            .detail(format!("wyczyszczono {cleared} wpisów")),
    );
    Json(json!({ "ok": true, "cleared": cleared }))
}
