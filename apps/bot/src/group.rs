//! Group/community subcommand tables, ported from
//! `plugins/group/group-settings.ts` and `group-community.ts`. Pure data +
//! lookup via the subcommand Router (#182); the live group-metadata calls
//! behind each subcommand remain pending (see parity matrix).

use crate::subcommand::{Router, Subcommand};

/// group-settings (`g`/`group`) subcommands with aliases and permission need.
pub static GROUP_SETTINGS_COMMANDS: &[Subcommand] = &[
    Subcommand {
        names: &["open", "o"],
        usage: "",
        need: "manage",
    },
    Subcommand {
        names: &["close", "c"],
        usage: "",
        need: "manage",
    },
    Subcommand {
        names: &["lock"],
        usage: "",
        need: "manage",
    },
    Subcommand {
        names: &["unlock"],
        usage: "",
        need: "manage",
    },
    Subcommand {
        names: &["add", "a"],
        usage: "@user",
        need: "manage",
    },
    Subcommand {
        names: &["kick", "k"],
        usage: "@user",
        need: "manage",
    },
    Subcommand {
        names: &["promote", "p"],
        usage: "@user",
        need: "manage",
    },
    Subcommand {
        names: &["demote", "d"],
        usage: "@user",
        need: "manage",
    },
    Subcommand {
        names: &["link", "l"],
        usage: "",
        need: "manage",
    },
    Subcommand {
        names: &["revoke", "r"],
        usage: "",
        need: "manage",
    },
    Subcommand {
        names: &["dl"],
        usage: "",
        need: "manage",
    },
    Subcommand {
        names: &["info", "i"],
        usage: "",
        need: "admin",
    },
    Subcommand {
        names: &["subject", "name"],
        usage: "<name>",
        need: "manage",
    },
    Subcommand {
        names: &["desc"],
        usage: "<text>",
        need: "manage",
    },
    Subcommand {
        names: &["pp"],
        usage: "",
        need: "member",
    },
    Subcommand {
        names: &["setpp"],
        usage: "<quoted image>",
        need: "manage",
    },
    Subcommand {
        names: &["delpp"],
        usage: "",
        need: "manage",
    },
    Subcommand {
        names: &["addmode"],
        usage: "<all|contacts>",
        need: "manage",
    },
    Subcommand {
        names: &["approval"],
        usage: "<on|off>",
        need: "manage",
    },
    Subcommand {
        names: &["requests"],
        usage: "",
        need: "manage",
    },
];

/// group-community (`community`/`komunitas`/`cm`) subcommands.
pub static COMMUNITY_COMMANDS: &[Subcommand] = &[
    Subcommand {
        names: &["info", "i"],
        usage: "",
        need: "view",
    },
    Subcommand {
        names: &["groups"],
        usage: "",
        need: "view",
    },
    Subcommand {
        names: &["list"],
        usage: "",
        need: "owner",
    },
    Subcommand {
        names: &["create"],
        usage: "<name>",
        need: "owner",
    },
    Subcommand {
        names: &["newgroup"],
        usage: "<name>",
        need: "manage",
    },
    Subcommand {
        names: &["link"],
        usage: "",
        need: "manage",
    },
];

pub fn group_settings_router() -> Router {
    Router::new("Group Settings", GROUP_SETTINGS_COMMANDS)
}

pub fn community_router() -> Router {
    Router::new("Community", COMMUNITY_COMMANDS)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn group_settings_lookup_and_help() {
        let r = group_settings_router();
        assert_eq!(r.find("kick").unwrap().need, "manage");
        assert_eq!(r.find("k").unwrap().names[0], "kick");
        assert_eq!(r.find("info").unwrap().need, "admin");
        assert_eq!(r.find("pp").unwrap().need, "member");
        assert!(r.find("nope").is_none());
        let help = r.help(".g");
        assert!(help.contains("• .g open (o)"));
        assert!(help.contains("• .g kick @user"));
    }

    #[test]
    fn community_lookup() {
        let r = community_router();
        assert_eq!(r.find("create").unwrap().need, "owner");
        assert_eq!(r.find("i").unwrap().need, "view");
    }
}
