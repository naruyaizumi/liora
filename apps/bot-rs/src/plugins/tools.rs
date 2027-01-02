//! `tools` category plugin handlers (echo, msg, stalk, tourl, tool).

use super::{reply_text, subcommand_plugin};
use crate::commands::CommandCtx;
use whatsapp_rust::futures::future::BoxFuture;

pub fn echo<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let text = if ctx.args.is_empty() {
        "echo what?".to_string()
    } else {
        ctx.args.join(" ")
    };
    reply_text(ctx, text)
}

pub fn msg<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let r = crate::msgaction::msg_actions_router();
    subcommand_plugin(ctx, &r)
}

/// Live-only action wrapper: replies with the command's usage and notes that
/// the action itself requires the live WhatsApp runtime / external services.
fn live_only<'a>(
    ctx: &'a CommandCtx<'a>,
    usage: &'static str,
) -> BoxFuture<'a, anyhow::Result<()>> {
    let text = format!(
        "{usage}\n\n(this action requires the live WhatsApp runtime / external services — not yet ported)"
    );
    reply_text(ctx, text)
}

pub fn stalk<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    live_only(
        ctx,
        "*Stalk*\nUsage: stalk <username|jid|@mention> — external lookups",
    )
}

pub fn tourl<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    live_only(
        ctx,
        "*Upload to URL*\nUsage: reply to media with tourl [server] — external upload services",
    )
}

pub fn tool<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    live_only(
        ctx,
        "*Client tools*\nUsage: to <presence|block|unblock|read|…> — live client ops",
    )
}
