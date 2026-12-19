use crate::access_log::AccessEntry;
use crate::auth;
use crate::error::AppError;
use crate::settings::DuplicatePolicy;
use crate::state::AppState;
use crate::zip_download::{self, PARTIAL_UPLOAD_PREFIX};
use axum::{
    body::Body,
    extract::{ConnectInfo, Multipart, Query, Request, State},
    http::{header, HeaderMap, HeaderValue},
    response::{IntoResponse, Json, Response},
};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::net::SocketAddr;
use std::path::{Component, Path, PathBuf};
use tokio::io::AsyncWriteExt;
use tower::ServiceExt;
use tower_http::services::ServeFile;

const SYSTEM_JUNK_NAMES: &[&str] = &[".ds_store", "thumbs.db", "desktop.ini", ".spotlight-v100", ".trashes"];
const WINDOWS_RESERVED: &[&str] = &[
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

fn log_path(root: &Path, p: &Path) -> String {
    p.strip_prefix(root)
        .unwrap_or(p)
        .to_string_lossy()
        .replace('\\', "/")
}

fn sanitize_header_value(s: &str) -> String {
    s.chars()
        .map(|c| {
            if c == '"' || c == '\\' || c == '\r' || c == '\n' {
                '_'
            } else {
                c
            }
        })
        .collect()
}

fn random_hex_token() -> String {
    let mut bytes = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut bytes);
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn format_bytes_human(bytes: u64) -> String {
    const UNITS: &[&str] = &["B", "KB", "MB", "GB", "TB"];
    let mut val = bytes as f64;
    let mut i = 0;
    while val >= 1024.0 && i < UNITS.len() - 1 {
        val /= 1024.0;
        i += 1;
    }
    if i == 0 || val >= 10.0 {
        format!("{val:.0} {}", UNITS[i])
    } else {
        format!("{val:.1} {}", UNITS[i])
    }
}

#[derive(Deserialize)]
pub struct PathQuery {
    #[serde(default)]
    path: Option<String>,
    /// When present, force the download handler to send
    /// Content-Disposition: attachment instead of serving inline.
    #[serde(default)]
    download: Option<String>,
    /// Explicit relative file path for folder uploads (e.g. "Wakacje/Dzien1/IMG_01.jpg").
    /// Sent separately from multipart `filename` because mobile browsers (iOS Safari,
    /// Android Chrome) often strip or mangle slashes and Unicode inside Content-Disposition.
    #[serde(default)]
    relpath: Option<String>,
    /// Optional per-upload duplicate handling override ("rename" | "skip" | "overwrite").
    /// Non-admin users can never escalate to "overwrite" unless server policy allows it.
    #[serde(default)]
    duplicate: Option<String>,
}

#[derive(Deserialize)]
pub struct MkdirRequest {
    path: String,
    name: String,
}

#[derive(Deserialize)]
pub struct DeleteRequest {
    path: String,
}

#[derive(Deserialize)]
pub struct DeleteBatchRequest {
    paths: Vec<String>,
}

#[derive(Deserialize)]
pub struct RenameRequest {
    path: String,
    new_name: String,
}

#[derive(Serialize)]
struct Entry {
    name: String,
    is_dir: bool,
    size: u64,
    modified: u64,
}

// ---------------------------------------------------------------------
// Path validation & cross-platform filename sanitization
// ---------------------------------------------------------------------

fn resolve_within_root(root: &Path, requested: &str) -> Option<PathBuf> {
    let normalized = requested.replace('\\', "/");
    let mut result = root.to_path_buf();
    for comp in Path::new(&normalized).components() {
        match comp {
            Component::Normal(part) => {
                let s = part.to_str()?;
                if s.is_empty() {
                    continue;
                }
                result.push(s);
            }
            Component::CurDir => {}
            Component::ParentDir => {
                if !result.pop() || !result.starts_with(root) {
                    return None;
                }
            }
            Component::RootDir | Component::Prefix(_) => {}
        }
    }
    if result.starts_with(root) {
        Some(result)
    } else {
        None
    }
}

fn truncate_filename_utf8(name: &str, max_bytes: usize) -> String {
    if name.len() <= max_bytes {
        return name.to_string();
    }
    if let Some(dot) = name.rfind('.') {
        let ext = &name[dot..];
        if ext.len() < 32 && ext.len() < max_bytes {
            let budget = max_bytes - ext.len();
            let mut end = 0;
            for (idx, ch) in name[..dot].char_indices() {
                if idx + ch.len_utf8() > budget {
                    break;
                }
                end = idx + ch.len_utf8();
            }
            if end > 0 {
                return format!("{}{ext}", &name[..end]);
            }
        }
    }
    let mut end = 0;
    for (idx, ch) in name.char_indices() {
        if idx + ch.len_utf8() > max_bytes {
            break;
        }
        end = idx + ch.len_utf8();
    }
    name[..end].to_string()
}

/// Validates and optionally sanitizes a single path segment (file or folder name).
/// Always rejects traversal markers (`.`, `..`), path separators, and NUL bytes.
/// When `sanitize_windows` is true, replaces characters forbidden on Windows/NTFS
/// (`:`, `*`, `?`, `"`, `<`, `>`, `|`, control chars) with `_` and trims trailing
/// dots/spaces so uploads from iOS/Android/macOS never fail on Windows Docker mounts.
fn sanitize_leaf_name(name: &str, sanitize_windows: bool) -> Result<String, AppError> {
    if name.contains('\0') {
        return Err(AppError::bad_request(
            "INVALID_FILENAME",
            "Nazwa pliku zawiera niedozwolony znak NUL.",
            Some(format!("Odrzucona nazwa: {:?}", name)),
            None,
        ));
    }

    let mut clean = name.trim().to_string();
    if clean == "." || clean == ".." {
        return Err(AppError::bad_request(
            "INVALID_FILENAME",
            format!("Niedozwolony segment ścieżki: „{clean}”."),
            Some("Segmenty „.” oraz „..” są zablokowane ze względów bezpieczeństwa.".to_string()),
            None,
        ));
    }
    if clean.contains(['/', '\\']) {
        return Err(AppError::bad_request(
            "INVALID_FILENAME",
            format!("Nazwa „{clean}” nie może zawierać ukośników (/ ani \\)."),
            None,
            None,
        ));
    }

    if sanitize_windows {
        clean = clean
            .chars()
            .map(|c| {
                if c.is_control() || matches!(c, ':' | '*' | '?' | '"' | '<' | '>' | '|') {
                    '_'
                } else {
                    c
                }
            })
            .collect::<String>();
        clean = clean.trim_end_matches(['.', ' ']).trim().to_string();

        // Guard against Windows reserved device names (CON, PRN, NUL, COM1, ...).
        let stem = clean.split('.').next().unwrap_or("");
        if WINDOWS_RESERVED.iter().any(|r| r.eq_ignore_ascii_case(stem)) {
            clean = format!("_{clean}");
        }
    }

    if clean.is_empty() || clean == "." || clean == ".." {
        return Err(AppError::bad_request(
            "INVALID_FILENAME",
            "Nazwa pliku lub folderu jest pusta po oczyszczeniu niedozwolonych znaków.",
            Some(format!("Oryginalna nazwa: {:?}", name)),
            Some("Użyj nazwy zawierającej litery lub cyfry.".to_string()),
        ));
    }

    if clean.len() > 255 {
        clean = truncate_filename_utf8(&clean, 255);
    }

    Ok(clean)
}

/// Validates a relative path that may contain subfolders (e.g.
/// "Wakacje2026/Plaza/IMG_01.jpg"). Leading/trailing/duplicate slashes are
/// ignored gracefully, while `..` or `.` segments are strictly rejected.
fn sanitize_relative_path(raw: &str, sanitize_windows: bool) -> Result<Vec<String>, AppError> {
    let mut segments = Vec::new();
    for part in raw.split(['/', '\\']) {
        if part.trim().is_empty() {
            continue;
        }
        segments.push(sanitize_leaf_name(part, sanitize_windows)?);
    }
    if segments.is_empty() {
        return Err(AppError::bad_request(
            "INVALID_FILENAME",
            "Przesłany plik nie posiada prawidłowej nazwy.",
            Some(format!("Otrzymana ścieżka: {:?}", raw)),
            None,
        ));
    }
    Ok(segments)
}

fn is_system_junk(file_name: &str) -> bool {
    let lower = file_name.to_ascii_lowercase();
    lower.starts_with("._") || SYSTEM_JUNK_NAMES.contains(&lower.as_str())
}

fn extension_of(name: &str) -> String {
    Path::new(name)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_default()
}

fn validate_existing(root: &Path, requested: &str) -> Result<PathBuf, AppError> {
    let logical = resolve_within_root(root, requested).ok_or_else(|| {
        AppError::bad_request(
            "INVALID_PATH",
            format!("Nieprawidłowa ścieżka: „{requested}”."),
            Some("Ścieżka próbowała wyjść poza udostępniony katalog główny.".to_string()),
            None,
        )
    })?;
    let canonical = std::fs::canonicalize(&logical).map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            AppError::not_found(
                format!(
                    "Nie znaleziono zasobu: „{}”.",
                    if requested.is_empty() { "/" } else { requested }
                ),
                Some(format!("Szczegóły OS: {e}")),
            )
        } else {
            AppError::from_io(&format!("dostęp do ścieżki „{requested}”"), e)
        }
    })?;
    if !canonical.starts_with(root) {
        return Err(AppError::forbidden(
            "PATH_ESCAPE",
            "Odmowa dostępu — ścieżka prowadzi poza udostępniony folder.",
            Some(format!("Zażądana ścieżka: „{requested}”")),
            None,
        ));
    }
    Ok(canonical)
}

async fn unique_destination(mut path: PathBuf) -> PathBuf {
    if tokio::fs::metadata(&path).await.is_err() {
        return path;
    }
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("plik")
        .to_string();
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_string());
    let parent = path
        .parent()
        .map(|p| p.to_path_buf())
        .unwrap_or_else(|| PathBuf::from("."));

    let mut i: u32 = 1;
    loop {
        let candidate_name = match &ext {
            Some(e) => format!("{stem} ({i}).{e}"),
            None => format!("{stem} ({i})"),
        };
        let candidate = parent.join(candidate_name);
        if tokio::fs::metadata(&candidate).await.is_err() {
            path = candidate;
            break;
        }
        i += 1;
    }
    path
}

// ---------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------

pub async fn list_handler(
    State(state): State<AppState>,
    Query(q): Query<PathQuery>,
) -> Result<Json<serde_json::Value>, AppError> {
    let rel = q.path.unwrap_or_default();
    let dir = validate_existing(&state.root, &rel)?;
    if !dir.is_dir() {
        return Err(AppError::bad_request(
            "NOT_A_DIRECTORY",
            format!("„{rel}” nie jest folderem."),
            None,
            None,
        ));
    }

    let show_hidden = state.settings.read().unwrap().show_hidden_files;

    let mut entries = Vec::new();
    let mut rd = tokio::fs::read_dir(&dir)
        .await
        .map_err(|e| AppError::from_io(&format!("odczyt zawartości folderu „{rel}”"), e))?;
    while let Some(entry) = rd
        .next_entry()
        .await
        .map_err(|e| AppError::from_io(&format!("odczyt wpisu w folderze „{rel}”"), e))?
    {
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with(PARTIAL_UPLOAD_PREFIX) {
            continue;
        }
        if !show_hidden && name.starts_with('.') {
            continue;
        }
        let meta = match entry.metadata().await {
            Ok(m) => m,
            Err(_) => continue,
        };
        let modified = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_secs())
            .unwrap_or(0);
        entries.push(Entry {
            name,
            is_dir: meta.is_dir(),
            size: meta.len(),
            modified,
        });
    }
    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    Ok(Json(json!({ "path": rel, "entries": entries })))
}

pub async fn download_handler(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    Query(q): Query<PathQuery>,
    req: Request<Body>,
) -> Result<Response, AppError> {
    let rel = q.path.clone().unwrap_or_default();
    let file_path = validate_existing(&state.root, &rel)?;
    if !file_path.is_file() {
        return Err(AppError::bad_request(
            "NOT_A_FILE",
            format!("„{rel}” jest folderem, a nie plikiem."),
            None,
            Some("Aby pobrać cały folder, użyj opcji „Pobierz jako ZIP”.".to_string()),
        ));
    }

    let size = tokio::fs::metadata(&file_path)
        .await
        .map(|m| m.len())
        .unwrap_or(0);
    state.access_log.record(
        AccessEntry::new(addr.ip(), "download", "ok")
            .path(log_path(&state.root, &file_path))
            .size(size),
    );

    let service = ServeFile::new(&file_path);
    let response = service.oneshot(req).await.map_err(|e| {
        AppError::internal(
            "DOWNLOAD_FAILED",
            format!("Nie udało się wysłać pliku „{rel}”."),
            Some(format!("Błąd strumieniowania: {e}")),
            None,
        )
    })?;
    let mut response = response.into_response();

    if q.download.is_some() {
        let filename = file_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("plik");
        let value = format!("attachment; filename=\"{}\"", sanitize_header_value(filename));
        if let Ok(hv) = HeaderValue::from_str(&value) {
            response.headers_mut().insert(header::CONTENT_DISPOSITION, hv);
        }
    }

    Ok(response)
}

pub async fn download_zip_handler(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Query(q): Query<PathQuery>,
    req: Request<Body>,
) -> Result<Response, AppError> {
    let settings = state.settings.read().unwrap().clone();
    let admin = auth::is_admin(&state, &headers);
    if !admin && !settings.allow_zip_download {
        return Err(AppError::forbidden(
            "ZIP_DISABLED",
            "Pobieranie folderów jako archiwum ZIP jest wyłączone w ustawieniach serwera.",
            None,
            Some("Administrator może włączyć tę funkcję w Panelu Administratora.".to_string()),
        ));
    }

    let rel = q.path.clone().unwrap_or_default();
    let dir_path = validate_existing(&state.root, &rel)?;
    if !dir_path.is_dir() {
        return Err(AppError::bad_request(
            "NOT_A_DIRECTORY",
            format!("„{rel}” nie jest folderem."),
            None,
            None,
        ));
    }

    let zip_display_name = dir_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("pobrane")
        .to_string();
    let temp_path = std::env::temp_dir().join(format!(
        "{}{}.zip",
        zip_download::TEMP_PREFIX,
        random_hex_token()
    ));

    let max_zip_bytes = settings.max_zip_bytes();
    let include_hidden = settings.show_hidden_files;
    let build_dir = dir_path.clone();
    let build_dest = temp_path.clone();
    let build_result = tokio::task::spawn_blocking(move || {
        zip_download::build_zip(&build_dir, &build_dest, max_zip_bytes, include_hidden)
    })
    .await
    .map_err(|e| {
        AppError::internal(
            "ZIP_TASK_PANIC",
            "Wewnętrzny błąd zadania podczas pakowania archiwum ZIP.",
            Some(e.to_string()),
            None,
        )
    })?;

    let (total_size, file_count) = match build_result {
        Ok(v) => v,
        Err(zip_download::ZipBuildError::TooLarge(seen)) => {
            state.access_log.record(
                AccessEntry::new(addr.ip(), "download_zip", "too_large")
                    .path(log_path(&state.root, &dir_path))
                    .size(seen),
            );
            return Err(AppError::payload_too_large(
                format!(
                    "Folder przekracza limit archiwum ZIP ({} MB). Przerwano po odczytaniu {}.",
                    settings.max_zip_mb,
                    format_bytes_human(seen)
                ),
                Some(format!(
                    "Folder: „{}” | Limit MAX_ZIP_MB: {} MB",
                    if rel.is_empty() { "/" } else { &rel },
                    settings.max_zip_mb
                )),
                Some(
                    "Pobierz mniejsze podfoldery osobno albo zwiększ limit archiwum ZIP w Panelu Administratora (pamiętaj też o limicie /tmp w docker-compose.yml)."
                        .to_string(),
                ),
            ));
        }
        Err(zip_download::ZipBuildError::Io(e)) => {
            state.access_log.record(
                AccessEntry::new(addr.ip(), "download_zip", "error")
                    .path(log_path(&state.root, &dir_path))
                    .detail(e.to_string()),
            );
            return Err(AppError::from_io(
                &format!("tworzenie archiwum ZIP dla „{}”", if rel.is_empty() { "/" } else { &rel }),
                e,
            ));
        }
    };

    state.access_log.record(
        AccessEntry::new(addr.ip(), "download_zip", "ok")
            .path(log_path(&state.root, &dir_path))
            .size(total_size)
            .detail(format!("{file_count} plików")),
    );

    let service = ServeFile::new(&temp_path);
    let response = service.oneshot(req).await.map_err(|e| {
        AppError::internal(
            "ZIP_STREAM_ERROR",
            "Utworzono archiwum ZIP, ale nie udało się go wysłać.",
            Some(e.to_string()),
            None,
        )
    })?;
    let mut response = response.into_response();

    let cd = format!(
        "attachment; filename=\"{}.zip\"",
        sanitize_header_value(&zip_display_name)
    );
    if let Ok(hv) = HeaderValue::from_str(&cd) {
        response.headers_mut().insert(header::CONTENT_DISPOSITION, hv);
    }

    Ok(response)
}

pub async fn upload_handler(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Query(q): Query<PathQuery>,
    mut multipart: Multipart,
) -> Result<Json<serde_json::Value>, AppError> {
    let settings = state.settings.read().unwrap().clone();
    let admin = auth::is_admin(&state, &headers);
    if !admin && !settings.allow_guest_upload {
        state.access_log.record(
            AccessEntry::new(addr.ip(), "upload", "forbidden")
                .detail("przesyłanie wyłączone dla zwykłych użytkowników"),
        );
        return Err(AppError::forbidden(
            "UPLOAD_DISABLED",
            "Przesyłanie plików jest obecnie wyłączone dla zwykłych użytkowników.",
            Some("Serwer działa w trybie tylko do odczytu dla gości.".to_string()),
            Some(
                "Zaloguj się jako administrator albo poproś administratora o włączenie opcji przesyłania w ustawieniach."
                    .to_string(),
            ),
        ));
    }

    let rel = q.path.unwrap_or_default();
    let target_dir = validate_existing(&state.root, &rel)?;
    if !target_dir.is_dir() {
        return Err(AppError::bad_request(
            "TARGET_NOT_DIR",
            format!("Folder docelowy „{rel}” nie jest katalogiem."),
            None,
            None,
        ));
    }

    // Effective duplicate policy: clients may request non-destructive "skip" or "rename",
    // while "overwrite" is only allowed if admin or if server default is already overwrite.
    let duplicate_policy = match q.duplicate.as_deref() {
        Some("skip") => DuplicatePolicy::Skip,
        Some("rename") => DuplicatePolicy::Rename,
        Some("overwrite") if admin || settings.duplicate_policy == DuplicatePolicy::Overwrite => {
            DuplicatePolicy::Overwrite
        }
        _ => settings.duplicate_policy,
    };

    let max_upload_bytes = settings.max_upload_bytes();
    let mut saved: Vec<String> = Vec::new();
    let mut skipped: Vec<serde_json::Value> = Vec::new();
    let mut form_relpath: Option<String> = q.relpath.filter(|s| !s.trim().is_empty());

    while let Some(mut field) = multipart.next_field().await.map_err(|e| {
        state.access_log.record(
            AccessEntry::new(addr.ip(), "upload", "multipart_error").detail(e.to_string()),
        );
        AppError::bad_request(
            "MULTIPART_PARSE_ERROR",
            "Nie udało się odczytać kolejnego elementu przesyłanego żądania.",
            Some(format!("Błąd parsera multipart: {e}")),
            Some(
                "Najczęstsze przyczyny: przerwane połączenie Wi-Fi na telefonie, wygaszenie ekranu podczas przesyłania lub uszkodzone żądanie przeglądarki. Spróbuj ponowić wysyłanie."
                    .to_string(),
            ),
        )
    })? {
        // Support passing relative path in a plain form field sent BEFORE the file field.
        if field.name() == Some("relative_path") && field.file_name().is_none() {
            if let Ok(val) = field.text().await {
                if !val.trim().is_empty() {
                    form_relpath = Some(val);
                }
            }
            continue;
        }

        let Some(part_file_name) = field.file_name().map(|s| s.to_string()) else {
            continue;
        };

        // Prefer explicit relative path (query `relpath` or form field `relative_path`),
        // falling back to Content-Disposition `filename`.
        let raw_rel_name = form_relpath
            .take()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or(part_file_name);

        let content_type = field.content_type().unwrap_or("brak").to_string();

        let segments = sanitize_relative_path(&raw_rel_name, settings.sanitize_windows_names)?;
        let (subfolders, file_name_slice) = segments.split_at(segments.len() - 1);
        let safe_name = &file_name_slice[0];
        let display_rel = segments.join("/");

        // Skip OS junk files inside uploaded folders when configured.
        if settings.ignore_system_files && is_system_junk(safe_name) {
            skipped.push(json!({
                "name": display_rel,
                "reason": "plik systemowy (pominięto zgodnie z ustawieniami)"
            }));
            // Drain stream cleanly so HTTP keep-alive connection stays reusable.
            while let Ok(Some(_)) = field.chunk().await {}
            continue;
        }

        // Extension allow/block checks.
        let ext = extension_of(safe_name);
        if !settings.allowed_extensions.is_empty() && !settings.allowed_extensions.contains(&ext) {
            state.access_log.record(
                AccessEntry::new(addr.ip(), "upload", "ext_not_allowed")
                    .path(display_rel.clone())
                    .detail(format!("rozszerzenie: .{ext}")),
            );
            return Err(AppError::bad_request(
                "EXTENSION_NOT_ALLOWED",
                format!(
                    "Plik „{display_rel}” ma niedozwolone rozszerzenie ({}).",
                    if ext.is_empty() { "brak rozszerzenia".to_string() } else { format!(".{ext}") }
                ),
                Some(format!(
                    "Dozwolone rozszerzenia: {}",
                    settings.allowed_extensions.join(", ")
                )),
                Some("Administrator może zmienić listę dozwolonych rozszerzeń w Panelu Administratora.".to_string()),
            ));
        }
        if !ext.is_empty() && settings.blocked_extensions.contains(&ext) {
            state.access_log.record(
                AccessEntry::new(addr.ip(), "upload", "ext_blocked")
                    .path(display_rel.clone())
                    .detail(format!("zablokowane rozszerzenie: .{ext}")),
            );
            return Err(AppError::bad_request(
                "EXTENSION_BLOCKED",
                format!("Plik „{display_rel}” ma zablokowane rozszerzenie (.{ext})."),
                Some(format!(
                    "Zablokowane rozszerzenia: {}",
                    settings.blocked_extensions.join(", ")
                )),
                Some("Administrator może zmienić listę zablokowanych rozszerzeń w Panelu Administratora.".to_string()),
            ));
        }

        // Create nested subfolders if uploading a folder tree.
        let mut dest_dir = target_dir.clone();
        if !subfolders.is_empty() {
            for seg in subfolders {
                dest_dir.push(seg);
            }
            if let Err(e) = tokio::fs::create_dir_all(&dest_dir).await {
                if e.kind() != std::io::ErrorKind::AlreadyExists || !dest_dir.is_dir() {
                    state.access_log.record(
                        AccessEntry::new(addr.ip(), "upload", "mkdir_error")
                            .path(display_rel.clone())
                            .detail(e.to_string()),
                    );
                    return Err(AppError::from_io(
                        &format!("tworzenie podfolderów dla „{display_rel}”"),
                        e,
                    ));
                }
            }
            let canon_dir = tokio::fs::canonicalize(&dest_dir).await.map_err(|e| {
                AppError::from_io(&format!("weryfikacja podfolderu dla „{display_rel}”"), e)
            })?;
            if !canon_dir.starts_with(&state.root) {
                return Err(AppError::forbidden(
                    "PATH_ESCAPE",
                    format!("Podfolder dla „{display_rel}” prowadzi poza udostępniony katalog."),
                    None,
                    None,
                ));
            }
            dest_dir = canon_dir;
        }

        let desired_dest = dest_dir.join(safe_name);
        if desired_dest.parent() != Some(dest_dir.as_path()) {
            return Err(AppError::bad_request(
                "INVALID_PATH",
                format!("Nieprawidłowa ścieżka docelowa dla „{display_rel}”."),
                None,
                None,
            ));
        }

        // Fast-path skip when duplicate_policy == Skip and target already exists.
        if duplicate_policy == DuplicatePolicy::Skip
            && tokio::fs::metadata(&desired_dest).await.is_ok()
        {
            while let Ok(Some(_)) = field.chunk().await {}
            state.access_log.record(
                AccessEntry::new(addr.ip(), "upload", "skipped_duplicate")
                    .path(log_path(&state.root, &desired_dest))
                    .content_type(content_type.clone()),
            );
            skipped.push(json!({
                "name": display_rel,
                "reason": "plik już istnieje (pominięto)"
            }));
            continue;
        }

        // Write to a temporary partial file in `dest_dir` first, so interrupted
        // mobile uploads never leave half-written corrupted files behind.
        let part_path = dest_dir.join(format!("{PARTIAL_UPLOAD_PREFIX}{}", random_hex_token()));
        let mut file = tokio::fs::File::create(&part_path).await.map_err(|e| {
            state.access_log.record(
                AccessEntry::new(addr.ip(), "upload", "create_error")
                    .path(display_rel.clone())
                    .detail(e.to_string()),
            );
            AppError::from_io(&format!("utworzenie pliku tymczasowego dla „{display_rel}”"), e)
        })?;

        let mut total: u64 = 0;
        let mut over_limit = false;

        loop {
            let chunk = match field.chunk().await {
                Ok(Some(c)) => c,
                Ok(None) => break,
                Err(e) => {
                    drop(file);
                    let _ = tokio::fs::remove_file(&part_path).await;
                    state.access_log.record(
                        AccessEntry::new(addr.ip(), "upload", "stream_error")
                            .path(display_rel.clone())
                            .size(total)
                            .content_type(content_type.clone())
                            .detail(e.to_string()),
                    );
                    return Err(AppError::bad_request(
                        "UPLOAD_STREAM_INTERRUPTED",
                        format!(
                            "Przerwano przesyłanie pliku „{display_rel}” po odebraniu {}.",
                            format_bytes_human(total)
                        ),
                        Some(format!("Błąd strumienia multipart: {e}")),
                        Some(
                            "Połączenie z telefonem/przeglądarką zostało zerwane w trakcie wysyłania (np. wygaszony ekran, zmiana sieci Wi-Fi lub anulowanie). Użyj przycisku „Ponów nieudane”."
                                .to_string(),
                        ),
                    ));
                }
            };

            total += chunk.len() as u64;
            if total > max_upload_bytes {
                over_limit = true;
                break;
            }

            if let Err(e) = file.write_all(&chunk).await {
                drop(file);
                let _ = tokio::fs::remove_file(&part_path).await;
                state.access_log.record(
                    AccessEntry::new(addr.ip(), "upload", "write_error")
                        .path(display_rel.clone())
                        .size(total)
                        .content_type(content_type.clone())
                        .detail(e.to_string()),
                );
                return Err(AppError::from_io(
                    &format!(
                        "zapis pliku „{display_rel}” (zapisano {})",
                        format_bytes_human(total)
                    ),
                    e,
                ));
            }
        }

        if over_limit {
            drop(file);
            let _ = tokio::fs::remove_file(&part_path).await;
            state.access_log.record(
                AccessEntry::new(addr.ip(), "upload", "too_large")
                    .path(display_rel.clone())
                    .size(total)
                    .content_type(content_type.clone()),
            );
            return Err(AppError::payload_too_large(
                format!(
                    "Plik „{display_rel}” przekracza dozwolony limit rozmiaru ({} MB).",
                    settings.max_upload_mb
                ),
                Some(format!(
                    "Odebrano już {} przed przerwaniem | Limit serwera: {} MB",
                    format_bytes_human(total),
                    settings.max_upload_mb
                )),
                Some("Administrator może zwiększyć limit w Panelu Administratora → Ustawienia.".to_string()),
            ));
        }

        if let Err(e) = file.flush().await {
            drop(file);
            let _ = tokio::fs::remove_file(&part_path).await;
            return Err(AppError::from_io(
                &format!("zakończenie zapisu pliku „{display_rel}”"),
                e,
            ));
        }
        drop(file);

        // Finalize: atomically move temp file to destination under a brief lock
        // so parallel uploads with identical names (e.g. iOS gallery) never clash.
        let final_dest = {
            let _guard = state.upload_finalize_lock.lock().await;
            match duplicate_policy {
                DuplicatePolicy::Skip => {
                    if tokio::fs::metadata(&desired_dest).await.is_ok() {
                        let _ = tokio::fs::remove_file(&part_path).await;
                        state.access_log.record(
                            AccessEntry::new(addr.ip(), "upload", "skipped_duplicate")
                                .path(log_path(&state.root, &desired_dest))
                                .size(total)
                                .content_type(content_type.clone()),
                        );
                        skipped.push(json!({
                            "name": display_rel,
                            "reason": "plik już istnieje (pominięto)"
                        }));
                        continue;
                    }
                    if let Err(e) = tokio::fs::rename(&part_path, &desired_dest).await {
                        let _ = tokio::fs::remove_file(&part_path).await;
                        return Err(AppError::from_io(
                            &format!("zapisanie pliku docelowego „{display_rel}”"),
                            e,
                        ));
                    }
                    desired_dest
                }
                DuplicatePolicy::Overwrite => {
                    if let Err(e) = tokio::fs::rename(&part_path, &desired_dest).await {
                        // On Windows mounts, rename over an existing file can fail;
                        // remove existing file first and retry.
                        let _ = tokio::fs::remove_file(&desired_dest).await;
                        if let Err(e2) = tokio::fs::rename(&part_path, &desired_dest).await {
                            let _ = tokio::fs::remove_file(&part_path).await;
                            return Err(AppError::from_io(
                                &format!("nadpisanie pliku „{display_rel}” (pierwszy błąd: {e})"),
                                e2,
                            ));
                        }
                    }
                    desired_dest
                }
                DuplicatePolicy::Rename => {
                    let chosen = unique_destination(desired_dest).await;
                    if let Err(e) = tokio::fs::rename(&part_path, &chosen).await {
                        let _ = tokio::fs::remove_file(&part_path).await;
                        return Err(AppError::from_io(
                            &format!("przeniesienie zapisanego pliku „{display_rel}”"),
                            e,
                        ));
                    }
                    chosen
                }
            }
        };

        let logged_rel = log_path(&state.root, &final_dest);
        state.access_log.record(
            AccessEntry::new(addr.ip(), "upload", "ok")
                .path(logged_rel.clone())
                .size(total)
                .content_type(content_type.clone()),
        );
        saved.push(logged_rel);
    }

    if saved.is_empty() && skipped.is_empty() {
        return Err(AppError::bad_request(
            "NO_FILES_IN_REQUEST",
            "Żądanie przesyłania nie zawierało żadnych plików.",
            Some("Multipart zakończył się bez żadnego pola z plikiem.".to_string()),
            Some("Upewnij się, że wybrany plik nie jest pusty i przeglądarka ma dostęp do pamięci telefonu.".to_string()),
        ));
    }

    Ok(Json(json!({
        "saved": saved,
        "skipped": skipped,
    })))
}

pub async fn mkdir_handler(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(body): Json<MkdirRequest>,
) -> Result<Json<serde_json::Value>, AppError> {
    let settings = state.settings.read().unwrap().clone();
    let admin = auth::is_admin(&state, &headers);
    if !admin && !settings.allow_guest_mkdir {
        return Err(AppError::forbidden(
            "MKDIR_DISABLED",
            "Tworzenie nowych folderów jest obecnie wyłączone dla zwykłych użytkowników.",
            None,
            Some("Zaloguj się jako administrator albo poproś o włączenie tej opcji w ustawieniach.".to_string()),
        ));
    }

    let target_dir = validate_existing(&state.root, &body.path)?;
    if !target_dir.is_dir() {
        return Err(AppError::bad_request(
            "TARGET_NOT_DIR",
            format!("Folder nadrzędny „{}” nie istnieje lub nie jest katalogiem.", body.path),
            None,
            None,
        ));
    }
    let safe_name = sanitize_leaf_name(&body.name, settings.sanitize_windows_names)?;

    let new_dir = target_dir.join(&safe_name);
    if new_dir.parent() != Some(target_dir.as_path()) {
        return Err(AppError::bad_request(
            "INVALID_PATH",
            "Nieprawidłowa ścieżka docelowa nowego folderu.",
            None,
            None,
        ));
    }

    tokio::fs::create_dir(&new_dir)
        .await
        .map_err(|e| AppError::from_io(&format!("utworzenie folderu „{safe_name}”"), e))?;
    state.access_log.record(
        AccessEntry::new(addr.ip(), "mkdir", "ok").path(log_path(&state.root, &new_dir)),
    );
    Ok(Json(json!({ "created": safe_name })))
}

pub async fn rename_handler(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    Json(body): Json<RenameRequest>,
) -> Result<Json<serde_json::Value>, AppError> {
    if body.path.trim().is_empty() {
        return Err(AppError::bad_request(
            "INVALID_PATH",
            "Nie można zmienić nazwy głównego folderu.",
            None,
            None,
        ));
    }
    let settings = state.settings.read().unwrap().clone();
    let target = validate_existing(&state.root, &body.path)?;
    if target == state.root {
        return Err(AppError::bad_request(
            "INVALID_PATH",
            "Nie można zmienić nazwy głównego folderu.",
            None,
            None,
        ));
    }

    let safe_new_name = sanitize_leaf_name(&body.new_name, settings.sanitize_windows_names)?;
    let parent = target.parent().ok_or_else(|| {
        AppError::bad_request(
            "INVALID_PATH",
            "Nie udało się ustalić katalogu nadrzędnego.",
            None,
            None,
        )
    })?;
    let dest = parent.join(&safe_new_name);
    if !dest.starts_with(&state.root) || dest.parent() != Some(parent) {
        return Err(AppError::forbidden(
            "PATH_ESCAPE",
            "Nowa ścieżka wykracza poza dozwolony katalog.",
            None,
            None,
        ));
    }

    if dest == target {
        return Ok(Json(json!({ "renamed": safe_new_name })));
    }
    if tokio::fs::metadata(&dest).await.is_ok() {
        return Err(AppError::conflict(
            format!("Element o nazwie „{safe_new_name}” już istnieje w tym folderze."),
            None,
            Some("Wybierz inną nazwę.".to_string()),
        ));
    }

    tokio::fs::rename(&target, &dest).await.map_err(|e| {
        AppError::from_io(
            &format!("zmiana nazwy „{}” na „{safe_new_name}”", body.path),
            e,
        )
    })?;

    state.access_log.record(
        AccessEntry::new(addr.ip(), "rename", "ok")
            .path(log_path(&state.root, &target))
            .detail(format!("-> {}", log_path(&state.root, &dest))),
    );
    Ok(Json(json!({ "renamed": safe_new_name })))
}

pub async fn delete_handler(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    Json(body): Json<DeleteRequest>,
) -> Result<Json<serde_json::Value>, AppError> {
    delete_one_internal(&state, addr.ip(), &body.path).await?;
    Ok(Json(json!({ "deleted": true })))
}

pub async fn delete_batch_handler(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    Json(body): Json<DeleteBatchRequest>,
) -> Result<Json<serde_json::Value>, AppError> {
    if body.paths.is_empty() {
        return Err(AppError::bad_request(
            "EMPTY_SELECTION",
            "Nie wybrano żadnych elementów do usunięcia.",
            None,
            None,
        ));
    }

    let mut deleted = Vec::new();
    let mut failed = Vec::new();

    for path in &body.paths {
        match delete_one_internal(&state, addr.ip(), path).await {
            Ok(()) => deleted.push(path.clone()),
            Err(err) => failed.push(json!({
                "path": path,
                "error": err.message,
                "code": err.code,
                "details": err.details,
            })),
        }
    }

    Ok(Json(json!({
        "deleted": deleted,
        "failed": failed,
    })))
}

async fn delete_one_internal(
    state: &AppState,
    ip: std::net::IpAddr,
    rel_path: &str,
) -> Result<(), AppError> {
    if rel_path.trim().is_empty() {
        return Err(AppError::bad_request(
            "CANNOT_DELETE_ROOT",
            "Nie można usunąć głównego folderu.",
            None,
            None,
        ));
    }
    let target = validate_existing(&state.root, rel_path)?;
    if target == state.root {
        return Err(AppError::bad_request(
            "CANNOT_DELETE_ROOT",
            "Nie można usunąć głównego folderu.",
            None,
            None,
        ));
    }

    let meta = tokio::fs::metadata(&target)
        .await
        .map_err(|e| AppError::from_io(&format!("odczyt metadanych „{rel_path}”"), e))?;
    let kind = if meta.is_dir() { "folder" } else { "plik" };
    if meta.is_dir() {
        tokio::fs::remove_dir_all(&target)
            .await
            .map_err(|e| AppError::from_io(&format!("usuwanie folderu „{rel_path}”"), e))?;
    } else {
        tokio::fs::remove_file(&target)
            .await
            .map_err(|e| AppError::from_io(&format!("usuwanie pliku „{rel_path}”"), e))?;
    }
    state.access_log.record(
        AccessEntry::new(ip, "delete", "ok")
            .path(log_path(&state.root, &target))
            .detail(kind),
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_relative_path_handles_leading_and_windows_chars() {
        let segs = sanitize_relative_path("/Wakacje 2026/IMG:10:20.jpg", true).unwrap();
        assert_eq!(segs, vec!["Wakacje 2026", "IMG_10_20.jpg"]);
    }

    #[test]
    fn sanitize_relative_path_rejects_traversal() {
        assert!(sanitize_relative_path("../secret.txt", true).is_err());
        assert!(sanitize_relative_path("a/../../b.jpg", true).is_err());
    }

    #[test]
    fn sanitize_windows_reserved_names() {
        let s = sanitize_leaf_name("CON.txt", true).unwrap();
        assert_eq!(s, "_CON.txt");
    }
}
