//! Environment-based configuration, mirroring the semantics of the Bun bot's
//! `.env.example` (OWNERS, PAIRING_NUMBER, PAIRING_CODE, SELF, log level).

use std::path::PathBuf;

#[derive(Debug, Clone)]
#[allow(dead_code)] // parity fields consumed by pending plugin ports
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
    /// Branding / misc parity with .env.example.
    pub watermark: String,
    pub author: String,
    pub stickpack: String,
    pub stickauth: String,
    pub thumbnail_url: Option<String>,
    /// Behavior flags.
    pub auto_read: bool,
    pub auto_read_status: bool,
    pub auto_typing: bool,
    pub log_pretty: bool,
    /// Calls engine.
    pub calls_enabled: bool,
    pub call_incoming: bool,
    /// Webhook.
    pub github_webhook_secret: Option<String>,
    pub github_repository: Option<String>,
    /// External services.
    pub catbox_userhash: Option<String>,
    /// Temp dir for media staging.
    pub tmp_dir: PathBuf,
}

fn bool_var(get: &impl Fn(&str) -> Option<String>, name: &str, default: bool) -> bool {
    get(name).map(|v| v == "true").unwrap_or(default)
}

fn opt_var(get: &impl Fn(&str) -> Option<String>, name: &str) -> Option<String> {
    get(name).filter(|s| !s.is_empty())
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
            watermark: get("WATERMARK").unwrap_or_else(|| "Liora".into()),
            author: get("AUTHOR").unwrap_or_else(|| "Naruya Izumi".into()),
            stickpack: get("STICKPACK").unwrap_or_else(|| "Liora".into()),
            stickauth: get("STICKAUTH").unwrap_or_default(),
            thumbnail_url: opt_var(&get, "THUMBNAIL_URL"),
            auto_read: bool_var(&get, "AUTO_READ", false),
            auto_read_status: bool_var(&get, "AUTO_READ_STATUS", false),
            auto_typing: bool_var(&get, "AUTO_TYPING", false),
            log_pretty: bool_var(&get, "LOG_PRETTY", false),
            calls_enabled: bool_var(&get, "CALLS_ENABLED", false),
            call_incoming: bool_var(&get, "CALL_INCOMING", false),
            github_webhook_secret: opt_var(&get, "GITHUB_WEBHOOK_SECRET"),
            github_repository: opt_var(&get, "GITHUB_REPOSITORY"),
            catbox_userhash: opt_var(&get, "CATBOX_USERHASH"),
            tmp_dir: get("LIORA_TMP")
                .map(PathBuf::from)
                .unwrap_or_else(std::env::temp_dir),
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
    fn full_env_surface_parity() {
        let keys = [
            "OWNERS",
            "PAIRING_NUMBER",
            "PAIRING_CODE",
            "SELF",
            "LOG_LEVEL",
            "LOG_PRETTY",
            "LIORA_DATABASE_DIR",
            "STORE_RETENTION_DAYS",
            "STORE_MAX_MESSAGES",
            "HOT_STORE_MAX_ENTRIES",
            "HOT_STORE_MAX_BYTES",
            "WATERMARK",
            "AUTHOR",
            "STICKPACK",
            "STICKAUTH",
            "THUMBNAIL_URL",
            "AUTO_READ",
            "AUTO_READ_STATUS",
            "AUTO_TYPING",
            "CALLS_ENABLED",
            "CALL_INCOMING",
            "GITHUB_WEBHOOK_SECRET",
            "GITHUB_REPOSITORY",
            "CATBOX_USERHASH",
            "LIORA_TMP",
        ];
        let bools = [
            "SELF",
            "LOG_PRETTY",
            "AUTO_READ",
            "AUTO_READ_STATUS",
            "AUTO_TYPING",
            "CALLS_ENABLED",
            "CALL_INCOMING",
        ];
        let pairs: Vec<(String, String)> = keys
            .iter()
            .map(|k| {
                (
                    k.to_string(),
                    if bools.contains(k) {
                        "true".to_string()
                    } else {
                        "x".to_string()
                    },
                )
            })
            .collect();
        let map: HashMap<String, String> = pairs.into_iter().collect();
        let cfg = Config::from_vars(move |k| map.get(k).cloned()).unwrap();
        assert_eq!(cfg.watermark, "x");
        assert_eq!(cfg.author, "x");
        assert_eq!(cfg.stickpack, "x");
        assert_eq!(cfg.stickauth, "x");
        assert_eq!(cfg.thumbnail_url.as_deref(), Some("x"));
        assert!(cfg.auto_read && cfg.auto_read_status && cfg.auto_typing && cfg.log_pretty);
        assert!(cfg.calls_enabled && cfg.call_incoming);
        assert_eq!(cfg.github_webhook_secret.as_deref(), Some("x"));
        assert_eq!(cfg.github_repository.as_deref(), Some("x"));
        assert_eq!(cfg.catbox_userhash.as_deref(), Some("x"));
        assert_eq!(cfg.tmp_dir, PathBuf::from("x"));
    }

    #[test]
    fn parses_owners_list() {
        let cfg = Config::from_vars(vars(&[("OWNERS", "6281,6282"), ("SELF", "true")])).unwrap();
        assert!(cfg.is_owner("6281@s.whatsapp.net"));
        assert!(cfg.is_owner("6282"));
        assert!(!cfg.is_owner("999@s.whatsapp.net"));
    }
}
