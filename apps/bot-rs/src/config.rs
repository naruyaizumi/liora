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
        Self::from_vars(|k| std::env::var(k).ok())
    }

    /// Testable core: `get` resolves a variable name to its value.
    pub fn from_vars(get: impl Fn(&str) -> Option<String>) -> anyhow::Result<Self> {
        let owners = get("OWNERS")
            .unwrap_or_default()
            .split([',', ' ', '\n'])
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
            .collect();

        let pairing_number = get("PAIRING_NUMBER").filter(|s| !s.is_empty());
        let pairing_code = get("PAIRING_CODE").filter(|s| !s.is_empty());
        let self_mode = get("SELF").map(|v| v == "true").unwrap_or(false);
        let log_level = get("LIORA_LOG_LEVEL").unwrap_or_else(|| "info".to_string());
        let database_dir = get("LIORA_DATABASE_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("database"));
        let store_retention_days = get("STORE_RETENTION_DAYS")
            .and_then(|v| v.parse().ok())
            .unwrap_or(14);
        let store_max_messages = get("STORE_MAX_MESSAGES")
            .and_then(|v| v.parse().ok())
            .unwrap_or(100_000);
        let hot_max_entries = get("HOT_STORE_MAX_ENTRIES")
            .and_then(|v| v.parse().ok())
            .unwrap_or(10_000);
        let hot_max_bytes = get("HOT_STORE_MAX_BYTES")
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
    use std::collections::HashMap;

    fn vars(pairs: &[(&str, &str)]) -> impl Fn(&str) -> Option<String> {
        let map: HashMap<String, String> = pairs
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect();
        move |k| map.get(k).cloned()
    }

    #[test]
    fn from_vars_defaults_when_empty() {
        let cfg = Config::from_vars(|_k| None).unwrap();
        assert!(cfg.owners.is_empty());
        assert!(!cfg.self_mode);
        assert_eq!(cfg.log_level, "info");
        assert_eq!(cfg.store_retention_days, 14);
        assert_eq!(cfg.store_max_messages, 100_000);
        assert_eq!(cfg.hot_max_entries, 10_000);
        assert_eq!(cfg.hot_max_bytes, 16 * 1024 * 1024);
    }

    #[test]
    fn from_vars_parses_all_fields() {
        let cfg = Config::from_vars(vars(&[
            ("OWNERS", "6281, 6282\n6283"),
            ("PAIRING_NUMBER", "6281"),
            ("PAIRING_CODE", "CUMICUMI"),
            ("SELF", "true"),
            ("LIORA_LOG_LEVEL", "debug"),
            ("LIORA_DATABASE_DIR", "/tmp/x"),
            ("STORE_RETENTION_DAYS", "7"),
            ("STORE_MAX_MESSAGES", "5000"),
            ("HOT_STORE_MAX_ENTRIES", "500"),
            ("HOT_STORE_MAX_BYTES", "1048576"),
        ]))
        .unwrap();
        assert_eq!(cfg.owners, vec!["6281", "6282", "6283"]);
        assert_eq!(cfg.pairing_number.as_deref(), Some("6281"));
        assert_eq!(cfg.pairing_code.as_deref(), Some("CUMICUMI"));
        assert!(cfg.self_mode);
        assert_eq!(cfg.log_level, "debug");
        assert_eq!(cfg.database_dir, PathBuf::from("/tmp/x"));
        assert_eq!(cfg.store_retention_days, 7);
        assert_eq!(cfg.store_max_messages, 5000);
        assert_eq!(cfg.hot_max_entries, 500);
        assert_eq!(cfg.hot_max_bytes, 1048576);
    }

    #[test]
    fn invalid_numbers_fall_back_to_defaults() {
        let cfg = Config::from_vars(vars(&[
            ("STORE_RETENTION_DAYS", "not-a-number"),
            ("HOT_STORE_MAX_BYTES", "-5"),
        ]))
        .unwrap();
        assert_eq!(cfg.store_retention_days, 14);
        assert_eq!(cfg.hot_max_bytes, 16 * 1024 * 1024);
    }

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
