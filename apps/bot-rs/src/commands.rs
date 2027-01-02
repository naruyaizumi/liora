//! Command router: preserves the existing prefix-based interaction model
//! (`/^[/!.]/` default, custom prefixes per plugin) with a registry and
//! permission gates. Stage 3 ports plugins onto this seam; the transport and
//! messaging layers never depend on it.

use crate::config::Config;
use crate::messaging::InboundMessage;
use crate::plugins::{Plugin, PLUGINS};
use crate::storage::{ColdStore, HotStore};
use std::sync::Arc;
use whatsapp_rust::prelude::*;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Gate {
    Public,
    Owner,
}

#[allow(dead_code)]
pub struct CommandCtx<'a> {
    pub message: &'a InboundMessage,
    pub args: &'a [String],
    pub ctx: &'a MessageContext,
    pub used_prefix: &'a str,
    pub command: &'a str,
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

pub struct Router {
    pub config: Arc<Config>,
    pub cold: Arc<ColdStore>,
    pub hot: Arc<HotStore>,
    in_flight: Arc<tokio::sync::Semaphore>,
}

impl Router {
    pub fn new(config: Arc<Config>, cold: Arc<ColdStore>, hot: Arc<HotStore>) -> Self {
        Self {
            config,
            cold,
            hot,
            in_flight: Arc::new(tokio::sync::Semaphore::new(64)),
        }
    }

    /// Bounded drain of in-flight command handlers, mirroring the Bun bot's
    /// 10s command-drain budget at shutdown. Returns the number of handlers
    /// still running when the timeout elapsed.
    pub async fn drain(&self, timeout: std::time::Duration) -> usize {
        let _ =
            tokio::time::timeout(timeout, Arc::clone(&self.in_flight).acquire_many_owned(64)).await;
        match self.in_flight.try_acquire_many(64) {
            Ok(owned) => {
                drop(owned);
                0
            }
            Err(_) => 64 - self.in_flight.available_permits(),
        }
    }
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

impl Router {
    /// Handle one inbound MessageContext: normalize, dedup, gate, dispatch.
    pub async fn handle(&self, ctx: MessageContext) {
        let permit = match self.in_flight.clone().acquire_owned().await {
            Ok(p) => p,
            Err(_) => return,
        };
        let result = self.handle_inner(ctx).await;
        drop(permit);
        result
    }

    async fn handle_inner(&self, ctx: MessageContext) {
        // Dedup before normalizing: duplicate events must not pay for the
        // full InboundMessage allocation (text, mentions, quoted refs).
        let info = &ctx.info;
        let dedup_key = format!(
            "{}:{}:{}",
            info.source.chat, info.id, info.source.is_from_me
        );
        if self.hot.contains(&dedup_key) {
            return;
        }
        match self.cold.claim(
            &info.source.chat.to_string(),
            &info.id,
            info.source.is_from_me,
            info.timestamp.as_secs(),
        ) {
            Ok(true) => self.hot.put(dedup_key, vec![1]),
            Ok(false) => return,
            Err(e) => {
                tracing::error!(error = %e, "dedup claim failed; dropping message");
                return;
            }
        }

        let msg = InboundMessage::from_context(&ctx);

        if msg.text.is_none() {
            return;
        }

        match route_message(&msg, &self.config) {
            RouteDecision::Drop => {}
            RouteDecision::Deny(reason) => {
                let text = match reason {
                    "owner" => "owner only",
                    "group" => "group only",
                    _ => return,
                };
                let _ = ctx.reply(text).await;
            }
            RouteDecision::Dispatch {
                plugin,
                prefix,
                name,
                args,
            } => {
                tracing::info!(
                    "{}",
                    format_command_log(
                        &msg.sender,
                        &msg.sender,
                        &msg.chat,
                        &format!("{prefix}{name}")
                    )
                );
                let cctx = CommandCtx {
                    message: &msg,
                    args: &args,
                    ctx: &ctx,
                    used_prefix: &prefix,
                    command: &name,
                };
                if let Err(e) = (PLUGINS[plugin].handler)(&cctx).await {
                    tracing::error!(plugin = PLUGINS[plugin].name, error = %e, "plugin failed");
                    let _ = ctx.reply("Something went wrong.").await;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::plugins::PLUGINS;

    #[test]
    fn default_prefixes_match() {
        let ping = &PLUGINS[0];
        assert!(parse_command(ping, "/ping").is_some());
        assert!(parse_command(ping, "!ping now").is_some());
        assert!(parse_command(ping, ".PING").is_some());
        assert!(parse_command(ping, "ping").is_none());
        assert!(parse_command(ping, "/pong").is_none());
    }

    #[test]
    fn args_are_split() {
        let menu = &PLUGINS[1];
        let (_, _, args) = parse_command(menu, ".help me please").unwrap();
        assert_eq!(args, "me please");
        assert!(parse_command(menu, "/help").is_some());
    }

    #[test]
    fn msg_command_routes_to_subcommand_plugin() {
        // `.msg` must reach the msg subcommand plugin, not echo.
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs() as i64;
        let cfg = test_config(&["6281"], false);
        let m = test_msg(".msg react", "6281@s.whatsapp.net", false, now);
        assert!(matches!(
            route_message(&m, &cfg),
            RouteDecision::Dispatch { name, .. } if name == "msg"
        ));
    }

    fn test_msg(text: &str, sender: &str, is_group: bool, ts: i64) -> InboundMessage {
        InboundMessage {
            id: "M1".into(),
            chat: if is_group {
                "g@g.us".into()
            } else {
                sender.into()
            },
            sender: sender.into(),
            sender_alt: None,
            is_group,
            is_from_me: false,
            timestamp: ts,
            text: Some(text.into()),
            mentions: vec![],
            quoted: None,
        }
    }

    fn test_config(owners: &[&str], self_mode: bool) -> Config {
        let o = owners.join(",");
        Config::from_vars(move |k| match k {
            "OWNERS" => Some(o.clone()),
            "SELF" => Some(self_mode.to_string()),
            _ => None,
        })
        .unwrap()
    }

    #[test]
    fn pipeline_dispatch_deny_and_drop() {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs() as i64;
        let cfg = test_config(&["6281"], true);

        let m = test_msg("/ping", "999@s.whatsapp.net", false, now);
        assert_eq!(route_message(&m, &cfg), RouteDecision::Deny("self"));
        let m = test_msg("/ping", "6281@s.whatsapp.net", false, now);
        assert!(matches!(
            route_message(&m, &cfg),
            RouteDecision::Dispatch { .. }
        ));
        let m = test_msg("/ping", "6281@s.whatsapp.net", false, now - 3600);
        assert_eq!(route_message(&m, &cfg), RouteDecision::Drop);
        let mut m = test_msg("/ping", "6281@s.whatsapp.net", false, now);
        m.is_from_me = true;
        assert_eq!(route_message(&m, &cfg), RouteDecision::Drop);
        let mut m = test_msg("/ping", "6281@s.whatsapp.net", false, now);
        m.text = None;
        assert_eq!(route_message(&m, &cfg), RouteDecision::Drop);
        let m = test_msg("hello", "6281@s.whatsapp.net", false, now);
        assert_eq!(route_message(&m, &cfg), RouteDecision::Drop);
    }

    #[test]
    fn subcommand_plugins_routing_and_gates() {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs() as i64;
        let cfg = test_config(&["6281"], false);

        // msg is public: dispatches in DM and group
        let m = test_msg(".msg", "999@s.whatsapp.net", false, now);
        assert!(matches!(
            route_message(&m, &cfg),
            RouteDecision::Dispatch { name, .. } if name == "msg"
        ));
        // group/g is group-only: denied in DM, dispatched in group
        let m = test_msg(".g", "999@s.whatsapp.net", false, now);
        assert_eq!(route_message(&m, &cfg), RouteDecision::Deny("group"));
        let m = test_msg(".g", "999@s.whatsapp.net", true, now);
        assert!(matches!(
            route_message(&m, &cfg),
            RouteDecision::Dispatch { name, .. } if name == "g"
        ));
        // community alias cm, group-only
        let m = test_msg("!cm", "999@s.whatsapp.net", true, now);
        assert!(matches!(
            route_message(&m, &cfg),
            RouteDecision::Dispatch { name, .. } if name == "cm"
        ));
        // chat is owner-only: denied for non-owner even in DM
        let m = test_msg(".chat", "999@s.whatsapp.net", false, now);
        assert_eq!(route_message(&m, &cfg), RouteDecision::Deny("owner"));
        let m = test_msg(".chat", "6281@s.whatsapp.net", false, now);
        assert!(matches!(
            route_message(&m, &cfg),
            RouteDecision::Dispatch { name, .. } if name == "chat"
        ));
    }

    #[test]
    fn command_log_formatting_matches_bun_labels() {
        assert_eq!(id_format("6281@s.whatsapp.net"), "PN");
        assert_eq!(id_format("999@lid"), "LID");
        assert_eq!(chat_context("123@g.us"), "Group");
        assert_eq!(chat_context("6281@s.whatsapp.net"), "Private");
        assert_eq!(chat_context("x@newsletter"), "Channel");
        assert_eq!(chat_context("status@broadcast"), "Broadcast");
        let line = format_command_log("Alice", "6281@s.whatsapp.net", "123@g.us", ".ping");
        assert!(line.contains(".ping executed"));
        assert!(line.contains("id=PN"));
        assert!(line.contains("chat=Group"));
    }

    #[test]
    fn gate_check_enforces_owner_group_and_self_mode() {
        let public = &PLUGINS[0]; // ping: Public, not group_only
        assert!(gate_check(public, false, false, false).is_ok());
        assert!(gate_check(public, false, false, true).is_err());
        assert!(gate_check(public, true, false, true).is_ok());

        let mut owner_plugin = Plugin {
            name: "owneronly",
            aliases: &[],
            category: "owner",
            help: &["owneronly"],
            gate: Gate::Owner,
            group_only: false,
            prefix: None,
            handler: PLUGINS[0].handler,
        };
        assert_eq!(gate_check(&owner_plugin, false, false, false), Err("owner"));
        assert!(gate_check(&owner_plugin, true, false, false).is_ok());

        owner_plugin.gate = Gate::Public;
        owner_plugin.group_only = true;
        assert_eq!(gate_check(&owner_plugin, true, false, false), Err("group"));
        assert!(gate_check(&owner_plugin, true, true, false).is_ok());
    }

    #[test]
    fn prefix_parsing_edge_cases() {
        let ping = &PLUGINS[0];
        assert!(parse_command(ping, "/").is_none());
        assert!(parse_command(ping, "").is_none());
        assert!(parse_command(ping, "/ping extra   spaces").is_some());
        assert!(parse_command(ping, "//ping").is_none());
        assert!(parse_command(ping, " /ping").is_none());
        assert!(parse_command(ping, "!PING").is_some());
        assert!(parse_command(ping, "!PING!").is_none());
        let (_, name, _) = parse_command(ping, ".ping").unwrap();
        assert_eq!(name, "ping");
    }

    #[test]
    fn stale_messages_are_dropped() {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs() as i64;
        assert!(!is_stale(now));
        assert!(!is_stale(now - STALE_SEC + 1));
        assert!(is_stale(now - STALE_SEC - 1));
    }
}

#[cfg(test)]
mod concurrency_tests {
    use super::*;
    use crate::storage::{ColdStore, HotStore};

    #[tokio::test]
    async fn concurrent_claims_only_one_wins_per_id() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("liora.db");
        let store = Arc::new(ColdStore::open(&path, 14, 10_000).unwrap());
        let mut handles = Vec::new();
        for _ in 0..64 {
            let store = Arc::clone(&store);
            handles.push(tokio::spawn(async move {
                store.claim("c@g.us", "same-id", false, 100).unwrap()
            }));
        }
        let results = futures_join_all(handles).await;
        assert_eq!(results.iter().filter(|r| **r).count(), 1);
    }

    #[tokio::test]
    async fn concurrent_claims_distinct_ids_all_win() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("liora.db");
        let store = Arc::new(ColdStore::open(&path, 14, 10_000).unwrap());
        let mut handles = Vec::new();
        for i in 0..64 {
            let store = Arc::clone(&store);
            handles.push(tokio::spawn(async move {
                store
                    .claim("c@g.us", &format!("id-{i}"), false, 100)
                    .unwrap()
            }));
        }
        let results = futures_join_all(handles).await;
        assert!(results.iter().all(|r| *r));
    }

    #[tokio::test]
    async fn hot_store_stays_bounded_under_concurrent_puts() {
        let hot = Arc::new(HotStore::new(100, 4096));
        let mut handles = Vec::new();
        for i in 0..500 {
            let hot = Arc::clone(&hot);
            handles.push(tokio::spawn(async move {
                hot.put(format!("k{i}"), vec![0u8; 32]);
                true
            }));
        }
        futures_join_all(handles).await;
        assert!(hot.len() <= 100);
        assert!(hot.bytes() <= 4096);
    }

    async fn futures_join_all(handles: Vec<tokio::task::JoinHandle<bool>>) -> Vec<bool> {
        let mut out = Vec::new();
        for h in handles {
            out.push(h.await.unwrap());
        }
        out
    }

    #[tokio::test]
    async fn drain_reports_zero_when_idle_and_counts_in_flight() {
        let dir = tempfile::tempdir().unwrap();
        let cold = Arc::new(ColdStore::open(&dir.path().join("liora.db"), 14, 100).unwrap());
        let hot = Arc::new(HotStore::new(10, 1024));
        let config = Arc::new(
            Config::from_vars(|k| match k {
                "LIORA_DATABASE_DIR" => Some(dir.path().to_string_lossy().to_string()),
                "HOT_STORE_MAX_ENTRIES" => Some("10".into()),
                "HOT_STORE_MAX_BYTES" => Some("1024".into()),
                "STORE_MAX_MESSAGES" => Some("100".into()),
                _ => None,
            })
            .unwrap(),
        );
        let router = Router::new(config, cold, hot);

        assert_eq!(router.drain(std::time::Duration::from_millis(100)).await, 0);

        let permit = router.in_flight.clone().acquire_owned().await.unwrap();
        let drained = router.drain(std::time::Duration::from_millis(100)).await;
        assert_eq!(drained, 1);
        drop(permit);
        assert_eq!(router.drain(std::time::Duration::from_secs(1)).await, 0);
    }
}
