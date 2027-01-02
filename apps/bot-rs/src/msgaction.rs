//! Pure decision tables ported from `plugins/tool/tool-msg.ts`: pin durations,
//! RSVP vote values, the subcommand table, and the permission gates for
//! message actions. Offline-testable.

use crate::subcommand::{Router, Subcommand};

/// tool-msg (`msg`) subcommands with aliases and permission need.
pub static MSG_ACTIONS_COMMANDS: &[Subcommand] = &[
    Subcommand {
        names: &["info"],
        usage: "",
        need: "owner",
    },
    Subcommand {
        names: &["results"],
        usage: "",
        need: "any",
    },
    Subcommand {
        names: &["react"],
        usage: "<emoji>",
        need: "any",
    },
    Subcommand {
        names: &["edit"],
        usage: "<text>",
        need: "owner",
    },
    Subcommand {
        names: &["delete", "del"],
        usage: "",
        need: "manage",
    },
    Subcommand {
        names: &["pin"],
        usage: "[24h|7d|30d]",
        need: "admin",
    },
    Subcommand {
        names: &["unpin"],
        usage: "",
        need: "admin",
    },
    Subcommand {
        names: &["keep"],
        usage: "",
        need: "admin",
    },
    Subcommand {
        names: &["unkeep"],
        usage: "",
        need: "admin",
    },
    Subcommand {
        names: &["star"],
        usage: "",
        need: "owner",
    },
    Subcommand {
        names: &["unstar"],
        usage: "",
        need: "owner",
    },
    Subcommand {
        names: &["vote"],
        usage: "<options>",
        need: "owner",
    },
    Subcommand {
        names: &["addoption"],
        usage: "<name>",
        need: "any",
    },
    Subcommand {
        names: &["rsvp"],
        usage: "<going|maybe|no>",
        need: "owner",
    },
    Subcommand {
        names: &["forward"],
        usage: "<jid>",
        need: "owner",
    },
];

pub fn msg_actions_router() -> Router {
    Router::new("Message Actions", MSG_ACTIONS_COMMANDS)
}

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
    fn msg_actions_lookup_and_help() {
        let r = msg_actions_router();
        assert_eq!(r.find("react").unwrap().need, "any");
        assert_eq!(r.find("del").unwrap().names[0], "delete");
        assert_eq!(r.find("pin").unwrap().need, "admin");
        assert!(r.find("nope").is_none());
        let help = r.help(".msg");
        assert!(help.contains("*Message Actions*"));
        assert!(help.contains("• .msg delete (del)"));
    }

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
