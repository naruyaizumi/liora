//! Subcommand router, ported from `lib/subcommand.ts` — reusable by the
//! group-settings, owner-chat, tool-msg, and owner-call plugin ports.
//! Pure and offline-testable.

pub struct Subcommand {
    pub names: &'static [&'static str],
    pub usage: &'static str,
    pub need: &'static str,
}

pub struct Router {
    pub title: String,
    index: std::collections::HashMap<&'static str, usize>,
    pub commands: &'static [Subcommand],
}

impl Router {
    pub fn new(title: &str, commands: &'static [Subcommand]) -> Self {
        let mut index = std::collections::HashMap::new();
        for (i, entry) in commands.iter().enumerate() {
            for name in entry.names {
                index.insert(*name, i);
            }
        }
        Self {
            title: title.to_string(),
            index,
            commands,
        }
    }

    pub fn find(&self, name: &str) -> Option<&Subcommand> {
        self.index.get(name).map(|i| &self.commands[*i])
    }

    /// Render the help text, mirroring createRouter's `help(prefix)`.
    pub fn help(&self, prefix: &str) -> String {
        let mut out = format!("*{}*\n\n", self.title);
        for entry in self.commands {
            let alias = if entry.names.len() > 1 {
                format!(" ({})", entry.names[1..].join(", "))
            } else {
                String::new()
            };
            let usage = if entry.usage.is_empty() {
                String::new()
            } else {
                format!(" {}", entry.usage)
            };
            out.push_str(&format!("• {prefix} {}{usage}{alias}\n", entry.names[0]));
        }
        out
    }
}

/// `restOf`: drop the first two whitespace-separated tokens (command + subcommand).
pub fn rest_of(text: &str) -> String {
    let t = text.trim_start();
    let Some(first_end) = t.find(char::is_whitespace) else {
        return String::new();
    };
    let rest = t[first_end..].trim_start();
    match rest.find(char::is_whitespace) {
        Some(second_end) => rest[second_end..].trim().to_string(),
        None => String::new(),
    }
}

/// `required`: error when a value is missing.
pub fn required<T>(value: Option<T>, what: &str) -> anyhow::Result<T> {
    value.ok_or_else(|| anyhow::anyhow!("missing {what}"))
}

/// `pick`: look up a key in a static map, else error.
pub fn pick<'a>(map: &'a [(&'static str, &'a str)], value: &str) -> anyhow::Result<&'a str> {
    map.iter()
        .find(|(k, _)| *k == value)
        .map(|(_, v)| *v)
        .ok_or_else(|| anyhow::anyhow!("unknown value: {value}"))
}

/// `jidOf`: normalize a user input into a JID, falling back to a default server.
pub fn jid_of(value: &str, fallback_server: &str) -> String {
    let v = value.trim().trim_start_matches('@');
    if v.contains('@') {
        v.to_string()
    } else {
        format!("{v}@{fallback_server}")
    }
}

/// `userOf`: the user part of a JID.
pub fn user_of(jid: &str) -> &str {
    jid.split('@').next().unwrap_or(jid)
}

/// `inviteCodeOf`: extract an invite code from a WhatsApp group invite URL.
pub fn invite_code_of(value: &str) -> Option<String> {
    let v = value.trim();
    if v.is_empty() {
        return None;
    }
    v.rsplit('/')
        .next()
        .filter(|c| {
            !c.is_empty()
                && c.chars()
                    .all(|ch| ch.is_ascii_alphanumeric() || ch == '-' || ch == '_')
        })
        .map(str::to_string)
}

/// Path-safety for the owner-file plugin: resolve `base.join(input)` and
/// ensure the result stays inside `base` (no traversal).
pub fn safe_join(base: &std::path::Path, input: &str) -> anyhow::Result<std::path::PathBuf> {
    let base = base.canonicalize().unwrap_or_else(|_| base.to_path_buf());
    let joined = base.join(input);
    let normalized = normalize_path(&joined);
    if normalized.starts_with(&base) {
        Ok(normalized)
    } else {
        Err(anyhow::anyhow!("path escapes base directory"))
    }
}

fn normalize_path(p: &std::path::Path) -> std::path::PathBuf {
    use std::path::Component;
    let mut out = std::path::PathBuf::new();
    for c in p.components() {
        match c {
            Component::CurDir => {}
            Component::ParentDir => {
                out.pop();
            }
            other => out.push(other.as_os_str()),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    static CMDS: &[Subcommand] = &[
        Subcommand {
            names: &["open", "on"],
            usage: "",
            need: "admin",
        },
        Subcommand {
            names: &["close", "off"],
            usage: "",
            need: "admin",
        },
        Subcommand {
            names: &["kick"],
            usage: "@user",
            need: "admin",
        },
    ];

    #[test]
    fn router_finds_by_alias_and_renders_help() {
        let r = Router::new("Group Settings", CMDS);
        assert_eq!(r.find("open").unwrap().need, "admin");
        assert_eq!(r.find("kick").unwrap().usage, "@user");
        assert!(r.find("nope").is_none());
        let help = r.help(".group");
        assert!(help.contains("*Group Settings*"));
        assert!(help.contains("• .group open (on)"));
        assert!(help.contains("• .group kick @user"));
    }

    #[test]
    fn rest_of_drops_two_tokens() {
        assert_eq!(rest_of("group open now please"), "now please");
        assert_eq!(rest_of("group open"), "");
        assert_eq!(rest_of("group"), "");
    }

    #[test]
    fn jid_and_user_helpers() {
        assert_eq!(jid_of("6281", "s.whatsapp.net"), "6281@s.whatsapp.net");
        assert_eq!(
            jid_of("6281@s.whatsapp.net", "s.whatsapp.net"),
            "6281@s.whatsapp.net"
        );
        assert_eq!(jid_of("@6281", "s.whatsapp.net"), "6281@s.whatsapp.net");
        assert_eq!(user_of("6281@s.whatsapp.net"), "6281");
        assert_eq!(pick(&[("all", "everyone")], "all").unwrap(), "everyone");
        assert!(pick(&[("all", "everyone")], "x").is_err());
        assert!(required(None::<i32>, "a quoted message").is_err());
    }

    #[test]
    fn invite_code_extraction() {
        assert_eq!(
            invite_code_of("https://chat.whatsapp.com/AbCdEf123"),
            Some("AbCdEf123".to_string())
        );
        assert_eq!(invite_code_of(""), None);
        assert_eq!(invite_code_of("https://chat.whatsapp.com/bad code!"), None);
    }

    #[test]
    fn safe_join_blocks_traversal() {
        let base = std::path::Path::new("/tmp/liora-base");
        std::fs::create_dir_all(base.join("sub")).unwrap();
        assert!(safe_join(base, "sub/file.txt").is_ok());
        assert!(safe_join(base, "../escape.txt").is_err());
        assert!(safe_join(base, "sub/../../escape.txt").is_err());
    }
}
