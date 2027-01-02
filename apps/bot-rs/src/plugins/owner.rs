//! `owner` category plugin handlers (chat subcommands).

use super::subcommand_plugin;
use crate::commands::CommandCtx;
use whatsapp_rust::futures::future::BoxFuture;

pub fn chat<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let r = crate::owner::owner_chat_router();
    subcommand_plugin(ctx, &r)
}
