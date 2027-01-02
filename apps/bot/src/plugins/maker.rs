//! `maker` category plugin handlers (sticker). EXIF pack metadata builder is
//! ported in `crate::sticker`; WebP conversion + send are live-only.

use super::reply_text;
use crate::commands::CommandCtx;
use whatsapp_rust::futures::future::BoxFuture;

pub fn sticker<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let text = format!(
        "*Sticker*\nUsage: {}{} [pack|author] — reply to image/video (WebP conversion is live-only)",
        ctx.used_prefix, ctx.command
    );
    reply_text(ctx, text)
}
