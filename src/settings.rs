use crate::error::AppError;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DuplicatePolicy {
    /// Automatically append " (1)", " (2)", ... to colliding filenames.
    Rename,
    /// Skip uploading files that already exist at the target path.
    Skip,
    /// Replace existing files at the target path.
    Overwrite,
}

impl Default for DuplicatePolicy {
    fn default() -> Self {
        Self::Rename
    }
}

/// Runtime-configurable application settings managed in the Admin Panel
/// and persisted to `settings.json`.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct AppSettings {
    pub server_name: String,
    pub lan_url: String,
    pub max_upload_mb: u64,
    pub max_zip_mb: u64,
    pub session_ttl_hours: u64,
    pub duplicate_policy: DuplicatePolicy,
    pub upload_concurrency: u8,
    pub upload_retries: u8,
    pub ignore_system_files: bool,
    pub sanitize_windows_names: bool,
    pub allow_guest_upload: bool,
    pub allow_guest_mkdir: bool,
    pub allow_zip_download: bool,
    pub show_hidden_files: bool,
    pub allowed_extensions: Vec<String>,
    pub blocked_extensions: Vec<String>,
    pub default_sort: String,
    pub default_view: String,
    pub verbose_errors: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            server_name: "Domowy serwer plików".to_string(),
            lan_url: String::new(),
            max_upload_mb: 20480,
            max_zip_mb: 4096,
            session_ttl_hours: 24,
            duplicate_policy: DuplicatePolicy::Rename,
            upload_concurrency: 2,
            upload_retries: 3,
            ignore_system_files: true,
            sanitize_windows_names: true,
            allow_guest_upload: true,
            allow_guest_mkdir: true,
            allow_zip_download: true,
            show_hidden_files: false,
            allowed_extensions: Vec::new(),
            blocked_extensions: Vec::new(),
            default_sort: "name_asc".to_string(),
            default_view: "list".to_string(),
            verbose_errors: true,
        }
    }
}

impl AppSettings {
    /// Builds default settings seeded from environment variables.
    pub fn from_env_defaults() -> Self {
        let mut s = Self::default();
        if let Ok(v) = std::env::var("SERVER_NAME") {
            if !v.trim().is_empty() {
                s.server_name = v.trim().to_string();
            }
        }
        if let Ok(v) = std::env::var("LAN_URL") {
            s.lan_url = v.trim().trim_end_matches('/').to_string();
        }
        if let Some(v) = env_u64("MAX_UPLOAD_MB") {
            s.max_upload_mb = v;
        }
        if let Some(v) = env_u64("MAX_ZIP_MB") {
            s.max_zip_mb = v;
        }
        if let Some(v) = env_u64("SESSION_TTL_HOURS") {
            s.session_ttl_hours = v;
        }
        let _ = s.normalize_and_validate();
        s
    }

    /// Loads settings from disk if the file exists, merging missing fields
    /// with env defaults. Falls back cleanly to defaults if the file does not
    /// exist or cannot be parsed.
    pub fn load_or_default(path: &Path) -> Self {
        let defaults = Self::from_env_defaults();
        match std::fs::read_to_string(path) {
            Ok(raw) => match serde_json::from_str::<AppSettings>(&raw) {
                Ok(mut parsed) => {
                    if parsed.normalize_and_validate().is_ok() {
                        tracing::info!("Wczytano ustawienia z pliku: {}", path.display());
                        parsed
                    } else {
                        tracing::warn!(
                            "Plik ustawień {} zawierał nieprawidłowe wartości — używam domyślnych.",
                            path.display()
                        );
                        defaults
                    }
                }
                Err(e) => {
                    tracing::warn!(
                        "Nie udało się sparsować pliku ustawień {} ({e}) — używam domyślnych.",
                        path.display()
                    );
                    defaults
                }
            },
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => defaults,
            Err(e) => {
                tracing::warn!(
                    "Nie można odczytać pliku ustawień {} ({e}) — używam domyślnych.",
                    path.display()
                );
                defaults
            }
        }
    }

    /// Persists settings to disk. Uses a temp file + rename when possible,
    /// falling back to direct write if rename is restricted on the mount.
    pub fn save_to(&self, path: &Path) -> Result<(), std::io::Error> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let content = serde_json::to_string_pretty(self)
            .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e.to_string()))?;
        let tmp = path.with_extension("json.tmp");
        if std::fs::write(&tmp, &content).is_ok() && std::fs::rename(&tmp, path).is_ok() {
            return Ok(());
        }
        let _ = std::fs::remove_file(&tmp);
        std::fs::write(path, content)
    }

    pub fn normalize_and_validate(&mut self) -> Result<(), AppError> {
        self.server_name = self.server_name.trim().to_string();
        if self.server_name.is_empty() {
            self.server_name = "Domowy serwer plików".to_string();
        }
        if self.server_name.chars().count() > 80 {
            return Err(AppError::bad_request(
                "INVALID_SETTING",
                "Nazwa serwera jest za długa (maksymalnie 80 znaków).",
                Some(format!("Podano {} znaków.", self.server_name.chars().count())),
                Some("Skróć nazwę serwera i zapisz ponownie.".to_string()),
            ));
        }

        self.lan_url = self.lan_url.trim().trim_end_matches('/').to_string();
        if !self.lan_url.is_empty()
            && !self.lan_url.starts_with("http://")
            && !self.lan_url.starts_with("https://")
        {
            return Err(AppError::bad_request(
                "INVALID_SETTING",
                "Adres LAN serwera musi zaczynać się od http:// lub https://.",
                Some(format!("Otrzymano: „{}”", self.lan_url)),
                Some("Przykład poprawnego adresu: http://192.168.1.50:8080".to_string()),
            ));
        }

        if self.max_upload_mb == 0 || self.max_upload_mb > 1_048_576 {
            return Err(AppError::bad_request(
                "INVALID_SETTING",
                "Maksymalny rozmiar pliku musi mieścić się w zakresie 1–1048576 MB.",
                Some(format!("Podano: {} MB", self.max_upload_mb)),
                None,
            ));
        }

        if self.max_zip_mb == 0 || self.max_zip_mb > 102_400 {
            return Err(AppError::bad_request(
                "INVALID_SETTING",
                "Maksymalny rozmiar archiwum ZIP musi mieścić się w zakresie 1–102400 MB.",
                Some(format!("Podano: {} MB", self.max_zip_mb)),
                Some("Pamiętaj, że archiwa ZIP są budowane w pamięci /tmp kontenera.".to_string()),
            ));
        }

        if self.session_ttl_hours == 0 || self.session_ttl_hours > 720 {
            return Err(AppError::bad_request(
                "INVALID_SETTING",
                "Czas trwania sesji administratora musi wynosić od 1 do 720 godzin.",
                Some(format!("Podano: {} h", self.session_ttl_hours)),
                None,
            ));
        }

        if self.upload_concurrency == 0 || self.upload_concurrency > 6 {
            return Err(AppError::bad_request(
                "INVALID_SETTING",
                "Liczba równoległych przesyłań musi wynosić od 1 do 6.",
                Some(format!("Podano: {}", self.upload_concurrency)),
                Some("Dla telefonów przez Wi-Fi zalecana wartość to 2 lub 3.".to_string()),
            ));
        }

        if self.upload_retries > 10 {
            return Err(AppError::bad_request(
                "INVALID_SETTING",
                "Liczba automatycznych ponowień nie może przekraczać 10.",
                Some(format!("Podano: {}", self.upload_retries)),
                None,
            ));
        }

        self.allowed_extensions = normalize_ext_list(&self.allowed_extensions);
        self.blocked_extensions = normalize_ext_list(&self.blocked_extensions);

        const VALID_SORTS: &[&str] = &[
            "name_asc",
            "name_desc",
            "date_desc",
            "date_asc",
            "size_desc",
            "size_asc",
        ];
        if !VALID_SORTS.contains(&self.default_sort.as_str()) {
            return Err(AppError::bad_request(
                "INVALID_SETTING",
                format!("Nieprawidłowe domyślne sortowanie: „{}”.", self.default_sort),
                Some(format!("Dozwolone wartości: {}", VALID_SORTS.join(", "))),
                None,
            ));
        }

        if self.default_view != "list" && self.default_view != "grid" {
            return Err(AppError::bad_request(
                "INVALID_SETTING",
                format!("Nieprawidłowy domyślny widok: „{}”.", self.default_view),
                Some("Dozwolone wartości: list, grid".to_string()),
                None,
            ));
        }

        Ok(())
    }

    pub fn max_upload_bytes(&self) -> u64 {
        self.max_upload_mb.saturating_mul(1024 * 1024)
    }

    pub fn max_zip_bytes(&self) -> u64 {
        self.max_zip_mb.saturating_mul(1024 * 1024)
    }
}

/// Resolves a writable settings file path, preferring `CONFIG_DIR/settings.json`
/// and falling back to `LOG_DIR/settings.json` if `CONFIG_DIR` isn't writable
/// (for example on an older docker-compose mount without `./config`).
pub fn resolve_settings_path(config_dir: &Path, log_dir: &Path) -> PathBuf {
    let primary = config_dir.join("settings.json");
    if primary.exists() {
        return primary;
    }
    if std::fs::create_dir_all(config_dir).is_ok() {
        let probe = config_dir.join(".write-probe");
        if std::fs::write(&probe, b"ok").is_ok() {
            let _ = std::fs::remove_file(&probe);
            return primary;
        }
    }
    let fallback = log_dir.join("settings.json");
    tracing::info!(
        "Katalog konfiguracji {} nie jest zapisywalny — zapis ustawień w {}",
        config_dir.display(),
        fallback.display()
    );
    fallback
}

fn env_u64(name: &str) -> Option<u64> {
    std::env::var(name).ok().and_then(|v| v.parse().ok())
}

fn normalize_ext_list(list: &[String]) -> Vec<String> {
    let mut out = Vec::new();
    for raw in list {
        for piece in raw.split([',', ';', ' ']) {
            let clean = piece.trim().trim_start_matches('.').to_ascii_lowercase();
            if !clean.is_empty() && !out.contains(&clean) {
                out.push(clean);
            }
        }
    }
    out
}
