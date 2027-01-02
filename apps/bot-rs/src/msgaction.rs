//! Pure decision tables ported from `plugins/tool/tool-msg.ts`: pin durations,
//! RSVP vote values, and the permission gates for message actions. Offline-testable.

/// Port of `PIN_SECONDS`.
pub fn pin_seconds(label: &str) -> Option<u64> {
    match label {
        "24h" => Some(86_400),
        "7d" => Some(604_800),
        "30d" => Some(2_592_000),
        _ => None,
    }
}

/// Port of `RSVP` (WhatsApp poll vote enum values).
pub fn rsvp_value(label: &str) -> Option<&'static str> {
    match label {
        "going" => Some("going"),
        "maybe" => Some("maybe"),
        "no" => Some("notGoing"),
        _ => None,
    }
}

/// Port of `moderator`: who may moderate a chat — groups need an admin,
/// direct chats need the owner.
pub fn moderator_gate(is_group: bool) -> &'static str {
    if is_group {
        "admin"
    } else {
        "owner"
    }
}

/// Port of `deleter`: deleting Liora's own message needs the moderator gate;
/// deleting someone else's message in a group needs message-manage, in DM the owner.
pub fn deleter_gate(quoted_from_me: bool, is_group: bool) -> &'static str {
    if quoted_from_me {
        moderator_gate(is_group)
    } else if is_group {
        "manage"
    } else {
        "owner"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pin_and_rsvp_tables() {
        assert_eq!(pin_seconds("24h"), Some(86_400));
        assert_eq!(pin_seconds("7d"), Some(604_800));
        assert_eq!(pin_seconds("30d"), Some(2_592_000));
        assert_eq!(pin_seconds("1h"), None);

        assert_eq!(rsvp_value("going"), Some("going"));
        assert_eq!(rsvp_value("maybe"), Some("maybe"));
        assert_eq!(rsvp_value("no"), Some("notGoing"));
        assert_eq!(rsvp_value("yes"), None);
    }

    #[test]
    fn gate_decisions() {
        assert_eq!(moderator_gate(true), "admin");
        assert_eq!(moderator_gate(false), "owner");
        assert_eq!(deleter_gate(true, true), "admin");
        assert_eq!(deleter_gate(true, false), "owner");
        assert_eq!(deleter_gate(false, true), "manage");
        assert_eq!(deleter_gate(false, false), "owner");
    }
}
