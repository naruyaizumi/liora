//! `tools` category plugin handlers (echo, msg subcommands).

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
