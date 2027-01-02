//! `info` category plugin handlers (ping/menu/os/rrs).

use super::{format_bytes, reply_text};
use crate::commands::CommandCtx;
use whatsapp_rust::futures::future::BoxFuture;

pub fn ping<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    reply_text(ctx, "pong".to_string())
}

pub fn menu<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let inp = ctx.args.first().cloned().unwrap_or_default().to_lowercase();
    let text = super::render_menu(
        if inp.is_empty() {
            None
        } else {
            Some(inp.as_str())
        },
        "/",
    );
    reply_text(ctx, text)
}

pub fn os<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let text = format!(
        "os: {} {}\narch: {}\ncpus: {}",
        std::env::consts::OS,
        std::env::var("LIORA_OS_VERSION").unwrap_or_else(|_| "unknown".into()),
        std::env::consts::ARCH,
        std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(0),
    );
    reply_text(ctx, text)
}

pub fn rrs<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let client = ctx.ctx.client.clone();
    let text = futures_block_on_rss();
    Box::pin(async move {
        let mem = client.memory_report().await;
        let body = format!("{text}\nclient caches: {mem:?}");
        ctx.ctx.reply(body).await?;
        Ok(())
    })
}

fn futures_block_on_rss() -> String {
    let rss_kb = std::fs::read_to_string("/proc/self/status")
        .ok()
        .and_then(|s| {
            s.lines()
                .find(|l| l.starts_with("VmRSS:"))
                .and_then(|l| l.split_whitespace().nth(1)?.parse::<u64>().ok())
        })
        .unwrap_or(0);
    format!("RSS: {}", format_bytes(rss_kb * 1024))
}
