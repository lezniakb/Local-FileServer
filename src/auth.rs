use crate::access_log::AccessEntry;
use crate::error::AppError;
use crate::state::{AppState, LoginAttempts, Session};
use axum::{
    body::Body,
    extract::{ConnectInfo, Request, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    middleware::Next,
    response::{IntoResponse, Json, Response},
};
use rand::RngCore;
use serde::Deserialize;
use serde_json::json;
use sha2::{Digest, Sha256};
use std::net::SocketAddr;
use std::time::{Duration, Instant};
use subtle::ConstantTimeEq;

const MAX_FAILED_ATTEMPTS: u32 = 5;
const LOCKOUT_DURATION: Duration = Duration::from_secs(15 * 60);
const SESSION_COOKIE: &str = "session";

#[derive(Deserialize)]
pub struct LoginRequest {
    password: String,
}

/// Reads the session token out of the request's Cookie header, if present.
pub fn session_token_from_headers(headers: &HeaderMap) -> Option<String> {
    let raw = headers.get(header::COOKIE)?.to_str().ok()?;
    for part in raw.split(';') {
        let part = part.trim();
        if let Some(value) = part.strip_prefix(&format!("{SESSION_COOKIE}=")) {
            if !value.is_empty() {
                return Some(value.to_string());
            }
        }
    }
    None
}

/// Returns `true` if the request carries a valid, unexpired administrator session.
pub fn is_admin(state: &AppState, headers: &HeaderMap) -> bool {
    session_token_from_headers(headers)
        .map(|token| {
            let sessions = state.sessions.read().unwrap();
            sessions
                .get(&token)
                .map(|s| s.expires_at > Instant::now())
                .unwrap_or(false)
        })
        .unwrap_or(false)
}

fn generate_token() -> String {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn set_cookie_header(token: &str, max_age_secs: u64) -> HeaderValue {
    // HttpOnly + SameSite=Strict; Secure is omitted intentionally for plain-HTTP LAN use.
    let cookie = format!(
        "{SESSION_COOKIE}={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age={max_age_secs}"
    );
    HeaderValue::from_str(&cookie).unwrap_or_else(|_| HeaderValue::from_static(""))
}

fn clear_cookie_header() -> HeaderValue {
    HeaderValue::from_static("session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0")
}

/// Middleware guarding administrator-only routes (deleting files, renaming,
/// managing application settings, viewing logs/diagnostics).
pub async fn admin_middleware(
    State(state): State<AppState>,
    req: Request<Body>,
    next: Next,
) -> Response {
    if !is_admin(&state, req.headers()) {
        return AppError::unauthorized(
            "Ta operacja wymaga uprawnień administratora.",
            Some(
                "Kliknij przycisk „Administrator” w górnym pasku i zaloguj się hasłem administratora."
                    .to_string(),
            ),
        )
        .into_response();
    }
    next.run(req).await
}

pub async fn login_handler(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    Json(body): Json<LoginRequest>,
) -> Result<Response, AppError> {
    let ip = addr.ip();

    // Brute-force guard: lock out an IP after repeated failed admin logins.
    {
        let mut attempts = state.login_attempts.lock().unwrap();
        let entry = attempts.entry(ip).or_insert_with(LoginAttempts::new);
        if let Some(locked_until) = entry.locked_until {
            let now = Instant::now();
            if now < locked_until {
                let remaining_secs = locked_until.saturating_duration_since(now).as_secs();
                let remaining_min = (remaining_secs + 59) / 60;
                state
                    .access_log
                    .record(AccessEntry::new(ip, "admin_login", "locked_out"));
                return Err(AppError::too_many_requests(
                    format!(
                        "Zbyt wiele nieudanych prób logowania administratora. Spróbuj ponownie za ok. {remaining_min} min."
                    ),
                    Some(format!(
                        "Adres IP {ip} jest tymczasowo zablokowany (pozostało {remaining_secs} s)."
                    )),
                    Some(
                        "Odczekaj do końca blokady albo wyczyść blokady z innego zalogowanego urządzenia administratora."
                            .to_string(),
                    ),
                ));
            }
            *entry = LoginAttempts::new();
        }
    }

    // Constant-time comparison of SHA-256 digests.
    let provided_hash: [u8; 32] = Sha256::digest(body.password.as_bytes()).into();
    let ok: bool = provided_hash
        .as_slice()
        .ct_eq(state.password_hash.as_slice())
        .into();

    if !ok {
        let remaining_attempts = {
            let mut attempts = state.login_attempts.lock().unwrap();
            let entry = attempts.entry(ip).or_insert_with(LoginAttempts::new);
            entry.count += 1;
            if entry.count >= MAX_FAILED_ATTEMPTS {
                entry.locked_until = Some(Instant::now() + LOCKOUT_DURATION);
                0
            } else {
                MAX_FAILED_ATTEMPTS - entry.count
            }
        };
        state
            .access_log
            .record(AccessEntry::new(ip, "admin_login", "failed"));

        if remaining_attempts == 0 {
            return Err(AppError::too_many_requests(
                "Nieprawidłowe hasło administratora. Osiągnięto limit prób — logowanie zablokowane na 15 minut.",
                Some(format!("IP {ip} przekroczyło limit {MAX_FAILED_ATTEMPTS} nieudanych prób.")),
                Some("Sprawdź wartość APP_PASSWORD w pliku .env na serwerze.".to_string()),
            ));
        }

        return Err(AppError::bad_request(
            "INVALID_PASSWORD",
            format!(
                "Nieprawidłowe hasło administratora (pozostało prób przed blokadą: {remaining_attempts})."
            ),
            Some("Hasło administratora jest ustawione w zmiennej środowiskowej APP_PASSWORD w pliku .env.".to_string()),
            Some("Sprawdź wielkość liter i układ klawiatury.".to_string()),
        ));
    }

    state.login_attempts.lock().unwrap().remove(&ip);
    state
        .access_log
        .record(AccessEntry::new(ip, "admin_login", "ok"));

    let ttl_hours = state.settings.read().unwrap().session_ttl_hours.max(1);
    let session_ttl = Duration::from_secs(ttl_hours * 3600);

    let token = generate_token();
    state.sessions.write().unwrap().insert(
        token.clone(),
        Session {
            expires_at: Instant::now() + session_ttl,
            created_ip: ip,
        },
    );

    let mut res = Json(json!({ "ok": true, "is_admin": true })).into_response();
    res.headers_mut().insert(
        header::SET_COOKIE,
        set_cookie_header(&token, session_ttl.as_secs()),
    );
    Ok(res)
}

pub async fn logout_handler(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> impl IntoResponse {
    if let Some(token) = session_token_from_headers(&headers) {
        state.sessions.write().unwrap().remove(&token);
    }
    state
        .access_log
        .record(AccessEntry::new(addr.ip(), "admin_logout", "ok"));
    let mut res = Json(json!({ "ok": true, "is_admin": false })).into_response();
    res.headers_mut()
        .insert(header::SET_COOKIE, clear_cookie_header());
    res
}

pub async fn session_check_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> impl IntoResponse {
    let admin = is_admin(&state, &headers);
    (
        StatusCode::OK,
        Json(json!({ "authenticated": admin, "is_admin": admin })),
    )
}
