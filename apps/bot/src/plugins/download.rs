//! `downloader` category plugin handlers (download, play). Live/external-only
//! actions; URL classification helpers live in `crate::downloader`.

use super::reply_text;
use crate::commands::CommandCtx;
use whatsapp_rust::futures::future::BoxFuture;

fn live_only<'a>(
    ctx: &'a CommandCtx<'a>,
    usage: &'static str,
) -> BoxFuture<'a, anyhow::Result<()>> {
    let text =
        format!("{usage}\n\n(this action needs external downloader services — not yet ported)");
    reply_text(ctx, text)
}

pub fn download<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    live_only(
        ctx,
        "*Universal Downloader*\nUsage: download <supported URL>",
    )
}

pub fn play<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    live_only(
        ctx,
        "*YouTube Play*\nUsage: play s <query|URL> — yt-dlp fetch + voice note",
    )
}
