use crate::settings::AppSettings;
use std::collections::HashMap;
use std::net::IpAddr;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, RwLock};
use std::time::Instant;

/// Shared, cloneable application state. Everything mutable lives behind an Arc.
#[derive(Clone)]
pub struct AppState {
    /// Canonicalized absolute path to the shared directory. All file
    /// operations are validated against this root to prevent path
    /// traversal outside of it.
    pub root: PathBuf,
    /// SHA-256 digest of the configured administrator password.
    pub password_hash: [u8; 32],
    /// Active administrator sessions, keyed by opaque random token.
    pub sessions: Arc<RwLock<HashMap<String, Session>>>,
    /// Failed admin login tracking per source IP, used for brute-force lockout.
    pub login_attempts: Arc<Mutex<HashMap<IpAddr, LoginAttempts>>>,
    /// Dynamic runtime settings editable in the Admin Panel.
    pub settings: Arc<RwLock<AppSettings>>,
    /// Path where runtime settings are persisted as JSON.
    pub settings_path: PathBuf,
    /// Path to the append-only access log file (for viewing/clearing in Admin Panel).
    pub log_path: PathBuf,
    /// Append-only access log (IP, action, file metadata).
    pub access_log: crate::access_log::AccessLog,
    /// Serializes the tiny final rename step of uploads so concurrent
    /// uploads with identical filenames (e.g. iOS gallery `image.jpg`) never
    /// clobber each other.
    pub upload_finalize_lock: Arc<tokio::sync::Mutex<()>>,
    /// Server startup timestamp for uptime display in Admin Panel.
    pub started_at: Instant,
}

#[derive(Clone, Copy)]
pub struct Session {
    pub expires_at: Instant,
    pub created_ip: IpAddr,
}

#[derive(Clone, Copy)]
pub struct LoginAttempts {
    pub count: u32,
    pub locked_until: Option<Instant>,
}

impl LoginAttempts {
    pub fn new() -> Self {
        Self {
            count: 0,
            locked_until: None,
        }
    }
}

impl Default for LoginAttempts {
    fn default() -> Self {
        Self::new()
    }
}
