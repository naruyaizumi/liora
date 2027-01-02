//! `group` category plugin handlers (group settings, community, hidetag).

use super::{reply_text, subcommand_plugin};
use crate::commands::CommandCtx;
use whatsapp_rust::futures::future::BoxFuture;

pub fn group<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let r = crate::group::group_settings_router();
    subcommand_plugin(ctx, &r)
}

pub fn community<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let r = crate::group::community_router();
    subcommand_plugin(ctx, &r)
}

pub fn hidetag<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let text = format!(
        "*Hidetag*\nUsage: {}{} [text] — mentions every group member (admin-gated, live-only)",
        ctx.used_prefix, ctx.command
    );
    reply_text(ctx, text)
}
