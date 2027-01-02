//! `owner` category plugin handlers (chat, file, story, call).

use super::{reply_text, subcommand_plugin};
use crate::commands::CommandCtx;
use whatsapp_rust::futures::future::BoxFuture;

pub fn chat<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let r = crate::owner::owner_chat_router();
    subcommand_plugin(ctx, &r)
}

fn live_only<'a>(
    ctx: &'a CommandCtx<'a>,
    usage: &'static str,
) -> BoxFuture<'a, anyhow::Result<()>> {
    let text =
        format!("{usage}\n\n(this action requires the live WhatsApp runtime — not yet ported)");
    reply_text(ctx, text)
}

pub fn file<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    live_only(
        ctx,
        "*File Manager*\nUsage: file s|d|g|gd|r <path> — server fs (owner-gated)",
    )
}

pub fn story<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    live_only(
        ctx,
        "*Status*\nUsage: st <image|video|voice|text> — status broadcast",
    )
}

pub fn call<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    live_only(ctx, "*Call*\nUsage: call group confirm — voip ring")
}
