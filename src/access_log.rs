use std::net::IpAddr;
use std::path::PathBuf;
use tokio::fs::OpenOptions;
use tokio::io::AsyncWriteExt;
use tokio::sync::mpsc;

#[derive(Clone)]
pub struct AccessLog {
    tx: mpsc::UnboundedSender<String>,
}

/// One recorded action. `path`, `content_type` and `detail` are free-form,
/// client-influenced text (file/folder names, declared upload MIME type,
/// error messages) and are always quoted+escaped when written — never
/// interpolated raw — so a crafted file name (e.g. containing a newline)
/// can't forge extra log lines or break the one-line-per-action format.
pub struct AccessEntry {
    pub ip: IpAddr,
    pub action: &'static str,
    pub status: &'static str,
    pub path: Option<String>,
    pub size: Option<u64>,
    pub content_type: Option<String>,
    pub detail: Option<String>,
}

impl AccessEntry {
    pub fn new(ip: IpAddr, action: &'static str, status: &'static str) -> Self {
        Self {
            ip,
            action,
            status,
            path: None,
            size: None,
            content_type: None,
            detail: None,
        }
    }

    pub fn path(mut self, p: impl Into<String>) -> Self {
        self.path = Some(p.into());
        self
    }

    pub fn size(mut self, s: u64) -> Self {
        self.size = Some(s);
        self
    }

    pub fn content_type(mut self, ct: impl Into<String>) -> Self {
        self.content_type = Some(ct.into());
        self
    }

    pub fn detail(mut self, d: impl Into<String>) -> Self {
        self.detail = Some(d.into());
        self
    }

    fn to_line(&self) -> String {
        let ts = chrono::Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ");
        let mut line = format!("{ts} ip={} action={} status={}", self.ip, self.action, self.status);
        if let Some(p) = &self.path {
            line.push_str(" path=");
            line.push_str(&quote(p));
        }
        if let Some(s) = self.size {
            line.push_str(" size=");
            line.push_str(&s.to_string());
        }
        if let Some(ct) = &self.content_type {
            line.push_str(" content_type=");
            line.push_str(&quote(ct));
        }
        if let Some(d) = &self.detail {
            line.push_str(" detail=");
            line.push_str(&quote(d));
        }
        line.push('\n');
        line
    }
}

/// Quotes a value for the logfmt-style line, escaping embedded quotes,
/// backslashes, and newlines/carriage-returns. Without this, a file
/// literally named e.g. `evil\naction=delete status=ok` (a valid Linux
/// file name — only '/' and NUL are forbidden) could inject a fake extra
/// log line.
fn quote(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            _ => out.push(c),
        }
    }
    out.push('"');
    out
}

impl AccessLog {
    /// Opens (creating if needed) the log file at `path` and spawns a
    /// background task that owns it, serializing every write so entries
    /// from concurrent requests never interleave mid-line. Returns an
    /// error only if the file itself can't be opened/created (e.g.
    /// permissions on a bind-mounted host folder) — the caller decides
    /// what to do in that case; this function does no retrying.
    pub async fn start(path: PathBuf) -> std::io::Result<Self> {
        if let Some(parent) = path.parent() {
            tokio::fs::create_dir_all(parent).await?;
        }
        let mut file = OpenOptions::new().create(true).append(true).open(&path).await?;

        let (tx, mut rx) = mpsc::unbounded_channel::<String>();
        tokio::spawn(async move {
            while let Some(line) = rx.recv().await {
                if let Err(e) = file.write_all(line.as_bytes()).await {
                    tracing::warn!("nie udało się zapisać do pliku logu dostępu: {e}");
                }
            }
        });

        Ok(Self { tx })
    }

    /// A logger that discards everything. Used when the real log file
    /// couldn't be opened at startup, so the rest of the app can keep
    /// working without every handler needing an Option<AccessLog>.
    pub fn disabled() -> Self {
        let (tx, mut rx) = mpsc::unbounded_channel::<String>();
        tokio::spawn(async move { while rx.recv().await.is_some() {} });
        Self { tx }
    }

    /// Enqueues an entry and returns immediately; the actual write
    /// happens on the background task, so this never blocks a request on
    /// file IO.
    pub fn record(&self, entry: AccessEntry) {
        if self.tx.send(entry.to_line()).is_err() {
            tracing::warn!("logger dostępu nie działa, pomijam wpis");
        }
    }
}
