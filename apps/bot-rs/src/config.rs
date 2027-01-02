//! Environment-based configuration, mirroring the semantics of the Bun bot's
//! `.env.example` (OWNERS, PAIRING_NUMBER, PAIRING_CODE, SELF, log level).

use std::path::PathBuf;

#[derive(Debug, Clone)]
pub struct Config {
    /// Phone numbers (no '+', no leading zero) allowed to use owner commands.
    pub owners: Vec<String>,
    /// Phone number used for pairing-code linking on first run.
    pub pairing_number: Option<String>,
    /// Optional custom 8-char pairing code.
    pub pairing_code: Option<String>,
    /// Private mode: only owners may use commands.
    pub self_mode: bool,
    /// Log level for tracing (silent|error|warn|info|debug|trace).
    pub log_level: String,
    /// Directory holding the SQLite databases.
    pub database_dir: PathBuf,
    /// Retention for stored application messages, in days.
    pub store_retention_days: u32,
    /// Hard cap on stored application messages.
    pub store_max_messages: u32,
    /// Hot Store bounds.
    pub hot_max_entries: usize,
    pub hot_max_bytes: usize,
}

impl Config {
    pub fn from_env() -> anyhow::Result<Self> {
        let owners = std::env::var("OWNERS")
            .unwrap_or_default()
            .split([',', ' ', '\n'])
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
            .collect();

        let pairing_number = std::env::var("PAIRING_NUMBER")
            .ok()
            .filter(|s| !s.is_empty());
        let pairing_code = std::env::var("PAIRING_CODE").ok().filter(|s| !s.is_empty());
        let self_mode = std::env::var("SELF").map(|v| v == "true").unwrap_or(false);
        let log_level = std::env::var("LIORA_LOG_LEVEL").unwrap_or_else(|_| "info".to_string());
        let database_dir = std::env::var("LIORA_DATABASE_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("database"));
        let store_retention_days = std::env::var("STORE_RETENTION_DAYS")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(14);
        let store_max_messages = std::env::var("STORE_MAX_MESSAGES")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(100_000);
        let hot_max_entries = std::env::var("HOT_STORE_MAX_ENTRIES")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(10_000);
        let hot_max_bytes = std::env::var("HOT_STORE_MAX_BYTES")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(16 * 1024 * 1024);

        Ok(Self {
            owners,
            pairing_number,
            pairing_code,
            self_mode,
            log_level,
            database_dir,
            store_retention_days,
            store_max_messages,
            hot_max_entries,
            hot_max_bytes,
        })
    }

    /// Path of the whatsapp-rust protocol database (library-owned schema).
    pub fn protocol_db_path(&self) -> PathBuf {
        self.database_dir.join("whatsapp.db")
    }

    /// Path of the Liora application database (Liora-owned schema).
    pub fn app_db_path(&self) -> PathBuf {
        self.database_dir.join("liora.db")
    }

    pub fn is_owner(&self, jid_user: &str) -> bool {
        let bare = jid_user.split('@').next().unwrap_or(jid_user);
        self.owners.iter().any(|o| o == bare || o == jid_user)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_owners_list() {
        let cfg = Config {
            owners: vec!["6281".into(), "6282".into()],
            pairing_number: None,
            pairing_code: None,
            self_mode: true,
            log_level: "info".into(),
            database_dir: PathBuf::from("database"),
            store_retention_days: 14,
            store_max_messages: 100_000,
            hot_max_entries: 10_000,
            hot_max_bytes: 1024,
        };
        assert!(cfg.is_owner("6281@s.whatsapp.net"));
        assert!(cfg.is_owner("6282"));
        assert!(!cfg.is_owner("999@s.whatsapp.net"));
    }
}
