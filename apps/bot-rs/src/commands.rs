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
}

pub struct Router {
    pub config: Arc<Config>,
    pub cold: Arc<ColdStore>,
    pub hot: Arc<HotStore>,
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

impl Router {
    /// Handle one inbound MessageContext: normalize, dedup, gate, dispatch.
    pub async fn handle(&self, ctx: MessageContext) {
        let msg = InboundMessage::from_context(&ctx);
        if msg.is_from_me {
            return;
        }

        let dedup_key = format!("{}:{}:{}", msg.chat, msg.id, msg.is_from_me);
        if self.hot.get(&dedup_key).is_some() {
            return;
        }
        match self.cold.claim(&msg.chat, &msg.id, msg.is_from_me, msg.timestamp) {
            Ok(true) => self.hot.put(dedup_key, vec![1]),
            Ok(false) => return,
            Err(e) => {
                tracing::error!(error = %e, "dedup claim failed; dropping message");
                return;
            }
        }

        let body = match &msg.text {
            Some(t) => t.clone(),
            None => return,
        };

        for plugin in PLUGINS {
            if let Some((_p, _name, args)) = parse_command(plugin, &body) {
                let is_owner = self.config.is_owner(&msg.sender);
                if plugin.gate == Gate::Owner && !is_owner {
                    let _ = ctx.reply("owner only").await;
                    return;
                }
                if plugin.group_only && !msg.is_group {
                    let _ = ctx.reply("group only").await;
                    return;
                }
                if self.config.self_mode && !is_owner {
                    return;
                }
                let arg_vec: Vec<String> = args.split_whitespace().map(str::to_string).collect();
                let cctx = CommandCtx { message: &msg, args: &arg_vec, ctx: &ctx };
                if let Err(e) = (plugin.handler)(&cctx).await {
                    tracing::error!(plugin = plugin.name, error = %e, "plugin failed");
                    let _ = ctx.reply("Something went wrong.").await;
                }
                return;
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
    fn echo_alias_works() {
        let echo = PLUGINS.iter().find(|p| p.name == "echo").unwrap();
        assert!(parse_command(echo, ".msg hello world").is_some());
    }
}
