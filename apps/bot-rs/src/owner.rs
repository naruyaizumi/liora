//! Owner command tables, ported from `plugins/owner/owner-chat.ts`: privacy
//! setting maps and mute durations. Pure and offline-testable; the actual
//! app-state calls need a live client.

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
