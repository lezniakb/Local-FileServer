use axum::{
    http::StatusCode,
    response::{IntoResponse, Json, Response},
};
use serde_json::json;

/// Structured, verbose error returned by every API handler.
/// Designed for a trusted LAN home fileserver: clearly explains *what*
/// went wrong, *why* (including OS/HTTP/validation details), and *how*
/// to fix it.
#[derive(Debug)]
pub struct AppError {
    pub status: StatusCode,
    pub code: &'static str,
    pub message: String,
    pub details: Option<String>,
    pub hint: Option<String>,
}

impl AppError {
    pub fn new(
        status: StatusCode,
        code: &'static str,
        message: impl Into<String>,
        details: Option<String>,
        hint: Option<String>,
    ) -> Self {
        Self {
            status,
            code,
            message: message.into(),
            details,
            hint,
        }
    }

    pub fn bad_request(
        code: &'static str,
        message: impl Into<String>,
        details: Option<String>,
        hint: Option<String>,
    ) -> Self {
        Self::new(StatusCode::BAD_REQUEST, code, message, details, hint)
    }

    pub fn unauthorized(message: impl Into<String>, hint: Option<String>) -> Self {
        Self::new(
            StatusCode::UNAUTHORIZED,
            "ADMIN_AUTH_REQUIRED",
            message,
            None,
            hint,
        )
    }

    pub fn forbidden(
        code: &'static str,
        message: impl Into<String>,
        details: Option<String>,
        hint: Option<String>,
    ) -> Self {
        Self::new(StatusCode::FORBIDDEN, code, message, details, hint)
    }

    pub fn not_found(message: impl Into<String>, details: Option<String>) -> Self {
        Self::new(
            StatusCode::NOT_FOUND,
            "NOT_FOUND",
            message,
            details,
            Some("Odśwież listę plików — zasób mógł zostać przeniesiony lub usunięty.".to_string()),
        )
    }

    pub fn conflict(
        message: impl Into<String>,
        details: Option<String>,
        hint: Option<String>,
    ) -> Self {
        Self::new(StatusCode::CONFLICT, "ALREADY_EXISTS", message, details, hint)
    }

    pub fn payload_too_large(
        message: impl Into<String>,
        details: Option<String>,
        hint: Option<String>,
    ) -> Self {
        Self::new(
            StatusCode::PAYLOAD_TOO_LARGE,
            "FILE_TOO_LARGE",
            message,
            details,
            hint,
        )
    }

    pub fn too_many_requests(
        message: impl Into<String>,
        details: Option<String>,
        hint: Option<String>,
    ) -> Self {
        Self::new(
            StatusCode::TOO_MANY_REQUESTS,
            "RATE_LIMITED",
            message,
            details,
            hint,
        )
    }

    pub fn insufficient_storage(
        message: impl Into<String>,
        details: Option<String>,
        hint: Option<String>,
    ) -> Self {
        Self::new(
            StatusCode::INSUFFICIENT_STORAGE,
            "DISK_FULL",
            message,
            details,
            hint,
        )
    }

    pub fn internal(
        code: &'static str,
        message: impl Into<String>,
        details: Option<String>,
        hint: Option<String>,
    ) -> Self {
        Self::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            code,
            message,
            details,
            hint,
        )
    }

    /// Maps a `std::io::Error` into a detailed, actionable `AppError`,
    /// preserving the operation context, OS error code, and a human-readable
    /// Polish explanation.
    pub fn from_io(context: &str, e: std::io::Error) -> Self {
        let raw_code = e.raw_os_error();
        let os_detail = format!(
            "Operacja: {context} | Rodzaj IO: {:?} | Kod OS: {} | Szczegóły: {e}",
            e.kind(),
            raw_code
                .map(|c| c.to_string())
                .unwrap_or_else(|| "brak".to_string())
        );

        // Detect ENOSPC (28 on Linux/macOS, 112 on Windows)
        if matches!(raw_code, Some(28) | Some(112)) {
            return Self::insufficient_storage(
                format!("Brak wolnego miejsca na dysku podczas operacji: {context}."),
                Some(os_detail),
                Some(
                    "Zwolnij miejsce na dysku serwera lub usuń niepotrzebne pliki w widoku Administratora."
                        .to_string(),
                ),
            );
        }

        // Detect EROFS (30 on Linux/macOS)
        if matches!(raw_code, Some(30)) {
            return Self::internal(
                "READ_ONLY_FILESYSTEM",
                format!("System plików jest zamontowany tylko do odczytu ({context})."),
                Some(os_detail),
                Some(
                    "Sprawdź konfigurację wolumenów w docker-compose.yml — udostępniony folder /data nie może mieć flagi :ro."
                        .to_string(),
                ),
            );
        }

        // Detect ENAMETOOLONG (36 on Linux, 206 on Windows) or Windows invalid filename (123)
        if matches!(raw_code, Some(36) | Some(206) | Some(123) | Some(22)) {
            return Self::bad_request(
                "INVALID_FILENAME",
                format!("System plików odrzucił nazwę pliku lub ścieżkę ({context})."),
                Some(os_detail),
                Some(
                    "Nazwa pliku lub ścieżka jest zbyt długa albo zawiera niedozwolone znaki (np. : * ? \" < > | na Windows). Włącz opcję automatycznej sanityzacji nazw w panelu administratora."
                        .to_string(),
                ),
            );
        }

        match e.kind() {
            std::io::ErrorKind::NotFound => Self::not_found(
                format!("Nie znaleziono pliku lub folderu ({context})."),
                Some(os_detail),
            ),
            std::io::ErrorKind::AlreadyExists => Self::conflict(
                format!("Element o tej nazwie już istnieje ({context})."),
                Some(os_detail),
                Some("Wybierz inną nazwę albo zmień politykę duplikatów w ustawieniach administratora.".to_string()),
            ),
            std::io::ErrorKind::PermissionDenied => Self::forbidden(
                "PERMISSION_DENIED",
                format!("Brak uprawnień systemu plików podczas operacji: {context}."),
                Some(os_detail),
                Some(
                    "Sprawdź uprawnienia udostępnionego folderu na hoście (użytkownik kontenera musi mieć prawo zapisu/odczytu)."
                        .to_string(),
                ),
            ),
            std::io::ErrorKind::InvalidInput => Self::bad_request(
                "INVALID_INPUT",
                format!("Nieprawidłowe dane lub nazwa dla operacji: {context}."),
                Some(os_detail),
                Some("Sprawdź czy nazwa pliku/folderu nie zawiera nietypowych znaków specjalnych.".to_string()),
            ),
            _ => {
                tracing::warn!("IO error ({context}): {e}");
                Self::internal(
                    "IO_ERROR",
                    format!("Błąd systemu plików podczas operacji: {context}."),
                    Some(os_detail),
                    Some("Sprawdź stan dysku, połączenie z wolumenem oraz logi serwera.".to_string()),
                )
            }
        }
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        if self.status.is_server_error() {
            tracing::error!(
                code = self.code,
                message = %self.message,
                details = ?self.details,
                "Server error response"
            );
        } else {
            tracing::warn!(
                status = %self.status.as_u16(),
                code = self.code,
                message = %self.message,
                details = ?self.details,
                "Client error response"
            );
        }

        let body = json!({
            "error": self.message,
            "code": self.code,
            "details": self.details,
            "hint": self.hint,
            "status": self.status.as_u16(),
        });
        (self.status, Json(body)).into_response()
    }
}

impl From<std::io::Error> for AppError {
    fn from(e: std::io::Error) -> Self {
        Self::from_io("operacja na systemie plików", e)
    }
}
