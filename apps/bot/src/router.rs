//! Pure command-routing core, split out of `commands.rs`: prefix parsing,
//! permission gates, stale filtering, routing decisions, and the command-log
//! format. No async, no storage, no transport — unit-testable offline.

use crate::config::Config;
use crate::messaging::InboundMessage;
use crate::plugins::{Plugin, PLUGINS};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Gate {
    Public,
    Owner,
}

/// Messages older than this are dropped, mirroring the Bun bot's
/// `isStale` (600s for notify-type upserts).
pub const STALE_SEC: i64 = 600;

pub fn is_stale(timestamp: i64) -> bool {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    now - timestamp > STALE_SEC
}

/// JID identity format label, mirroring handler.ts `getIdFormat`.
pub fn id_format(jid: &str) -> &'static str {
    if jid.ends_with("@lid") {
        "LID"
    } else if jid.ends_with("@s.whatsapp.net") {
        "PN"
    } else if jid.starts_with('@') {
        "Username"
    } else {
        "Unknown"
    }
}

/// Chat context label, mirroring handler.ts `getChatContext`.
pub fn chat_context(jid: &str) -> &'static str {
    if jid.ends_with("@g.us") {
        "Group"
    } else if jid.ends_with("@broadcast") {
        "Broadcast"
    } else if jid.ends_with("@newsletter") {
        "Channel"
    } else if jid.ends_with("@lid") || jid.ends_with("@s.whatsapp.net") {
        "Private"
    } else {
        "Unknown"
    }
}

/// Structured command-execution log line, mirroring handler.ts `printMessage`.
pub fn format_command_log(user: &str, sender: &str, chat: &str, cmd: &str) -> String {
    format!(
        "{cmd} executed | user={user} sender={sender} id={} chat={}",
        id_format(sender),
        chat_context(chat)
    )
}

/// Pure permission-gate decision, mirroring the Bun bot's plugin gates.
/// Returns Ok(()) when the command may run, otherwise a reason label.
pub fn gate_check(
    plugin: &Plugin,
    is_owner: bool,
    is_group: bool,
    self_mode: bool,
) -> Result<(), &'static str> {
    if plugin.gate == Gate::Owner && !is_owner {
        return Err("owner");
    }
    if plugin.group_only && !is_group {
        return Err("group");
    }
    if self_mode && !is_owner {
        return Err("self");
    }
    Ok(())
}

/// Match the default or plugin-specific prefix, mirroring the Bun bot's
/// `matchPrefix` semantics. Returns (matched_prefix, name, args_text).
pub fn parse_command(plugin: &Plugin, body: &str) -> Option<(String, String, String)> {
    let prefixes: Vec<String> = match plugin.prefix {
        Some(p) => vec![p.to_string()],
        None => vec!["/".into(), "!".into(), ".".into()],
    };
    for p in prefixes {
        if let Some(rest) = body.strip_prefix(&p) {
            let mut parts = rest.trim().splitn(2, char::is_whitespace);
            let name = parts.next().unwrap_or("").to_lowercase();
            let args = parts.next().unwrap_or("").to_string();
            if name == plugin.name || plugin.aliases.contains(&name.as_str()) {
                return Some((p, name, args));
            }
        }
    }
    None
}

/// Pure routing decision for a normalized inbound message — the offline-testable
/// core of the pipeline (stale/from-me/text/prefix/gates), separated from I/O.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RouteDecision {
    Drop,
    Deny(&'static str),
    Dispatch {
        plugin: usize,
        prefix: String,
        name: String,
        args: Vec<String>,
    },
}

pub fn route_message(msg: &InboundMessage, config: &Config) -> RouteDecision {
    if msg.is_from_me || is_stale(msg.timestamp) {
        return RouteDecision::Drop;
    }
    let body = match &msg.text {
        Some(t) => t,
        None => return RouteDecision::Drop,
    };
    for (i, plugin) in PLUGINS.iter().enumerate() {
        if let Some((p, name, args)) = parse_command(plugin, body) {
            let is_owner = config.is_owner(&msg.sender);
            return match gate_check(plugin, is_owner, msg.is_group, config.self_mode) {
                Ok(()) => RouteDecision::Dispatch {
                    plugin: i,
                    prefix: p,
                    name,
                    args: args.split_whitespace().map(str::to_string).collect(),
                },
                Err(reason) => RouteDecision::Deny(reason),
            };
        }
    }
    RouteDecision::Drop
}
