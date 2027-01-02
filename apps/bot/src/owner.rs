//! Owner command tables, ported from `plugins/owner/owner-chat.ts`: privacy
//! setting maps, mute durations, and the chat subcommand table. Pure and
//! offline-testable; the actual app-state calls need a live client.

use crate::subcommand::{Router, Subcommand};

/// owner-chat (`chat`) subcommands; the plugin itself is owner-gated.
pub static OWNER_CHAT_COMMANDS: &[Subcommand] = &[
    Subcommand {
        names: &["archive"],
        usage: "[jid]",
        need: "owner",
    },
    Subcommand {
        names: &["unarchive"],
        usage: "[jid]",
        need: "owner",
    },
    Subcommand {
        names: &["pin"],
        usage: "[jid]",
        need: "owner",
    },
    Subcommand {
        names: &["unpin"],
        usage: "[jid]",
        need: "owner",
    },
    Subcommand {
        names: &["read"],
        usage: "[jid]",
        need: "owner",
    },
    Subcommand {
        names: &["unread"],
        usage: "[jid]",
        need: "owner",
    },
    Subcommand {
        names: &["mute"],
        usage: "<8h|1w|always> [jid]",
        need: "owner",
    },
    Subcommand {
        names: &["unmute"],
        usage: "[jid]",
        need: "owner",
    },
    Subcommand {
        names: &["clear"],
        usage: "[jid]",
        need: "owner",
    },
    Subcommand {
        names: &["delete", "del"],
        usage: "[jid]",
        need: "owner",
    },
    Subcommand {
        names: &["timer"],
        usage: "<off|24h|7d|90d> [jid]",
        need: "owner",
    },
    Subcommand {
        names: &["block"],
        usage: "[jid]",
        need: "owner",
    },
    Subcommand {
        names: &["unblock"],
        usage: "[jid]",
        need: "owner",
    },
    Subcommand {
        names: &["blocklist"],
        usage: "",
        need: "owner",
    },
    Subcommand {
        names: &["presence"],
        usage: "[jid]",
        need: "owner",
    },
    Subcommand {
        names: &["privacy"],
        usage: "<setting> <value>",
        need: "owner",
    },
    Subcommand {
        names: &["info"],
        usage: "[jid]",
        need: "owner",
    },
];

pub fn owner_chat_router() -> Router {
    Router::new("Chat Commands", OWNER_CHAT_COMMANDS)
}

/// PRIVACY: subcommand → (app-state action, allowed values).
pub const PRIVACY: &[(&str, &str, &[&str])] = &[
    (
        "last",
        "updateLastSeenPrivacy",
        &["all", "contacts", "contact_blacklist", "none"],
    ),
    ("online", "updateOnlinePrivacy", &["all", "match_last_seen"]),
    (
        "photo",
        "updateProfilePicturePrivacy",
        &["all", "contacts", "contact_blacklist", "none"],
    ),
    (
        "status",
        "updateStatusPrivacy",
        &["all", "contacts", "contact_blacklist", "none"],
    ),
    ("receipts", "updateReadReceiptsPrivacy", &["all", "none"]),
    (
        "groupadd",
        "updateGroupsAddPrivacy",
        &["all", "contacts", "contact_blacklist"],
    ),
];

/// MUTE_MS: mute label → milliseconds.
pub fn mute_ms(label: &str) -> Option<u64> {
    match label {
        "8h" => Some(28_800_000),
        "1w" => Some(604_800_000),
        "always" => Some(3_153_600_000_000),
        _ => None,
    }
}

/// Resolve a privacy subcommand to (action, allowed values).
pub fn privacy_setting(name: &str) -> Option<(&'static str, &'static [&'static str])> {
    PRIVACY
        .iter()
        .find(|(n, _, _)| *n == name)
        .map(|(_, a, v)| (*a, *v))
}

/// Validate a privacy value against the allowed set.
pub fn is_valid_privacy_value(setting: &str, value: &str) -> bool {
    privacy_setting(setting)
        .map(|(_, allowed)| allowed.contains(&value))
        .unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn privacy_table_lookup() {
        assert_eq!(
            privacy_setting("receipts"),
            Some(("updateReadReceiptsPrivacy", &["all", "none"][..]))
        );
        assert!(privacy_setting("nope").is_none());
        assert!(is_valid_privacy_value("last", "contacts"));
        assert!(!is_valid_privacy_value("last", "everyone"));
        assert!(!is_valid_privacy_value("online", "none"));
        assert!(is_valid_privacy_value("online", "match_last_seen"));
    }

    #[test]
    fn mute_durations() {
        assert_eq!(mute_ms("8h"), Some(28_800_000));
        assert_eq!(mute_ms("1w"), Some(604_800_000));
        assert_eq!(mute_ms("always"), Some(3_153_600_000_000));
        assert_eq!(mute_ms("5m"), None);
    }
}
