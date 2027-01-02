//! Plugin registry — Stage 3 core. Mirrors the Bun bot's plugin contract:
//! each plugin declares name/aliases, a gate (public/owner/group), optional
//! custom prefix, and a handler. Media/call/webhook plugins are not ported
//! yet (see IMPLEMENTATION-STATUS.md); owner eval/exec are intentionally not
//! ported to a message-triggered path.

use crate::commands::{CommandCtx, Gate};
use whatsapp_rust::futures::future::BoxFuture;

pub struct Plugin {
    pub name: &'static str,
    pub aliases: &'static [&'static str],
    pub gate: Gate,
    pub group_only: bool,
    pub prefix: Option<&'static str>,
    pub handler: for<'a> fn(&'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>>,
}

fn ping<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let fut = ctx.ctx.reply("pong".to_string());
    Box::pin(async move {
        fut.await?;
        Ok(())
    })
}

fn menu<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let names: Vec<&str> = PLUGINS.iter().map(|p| p.name).collect();
    let text = format!("Commands: {}", names.join(", "));
    let fut = ctx.ctx.reply(text);
    Box::pin(async move {
        fut.await?;
        Ok(())
    })
}

fn os<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let text = format!(
        "os: {} {}\narch: {}\ncpus: {}",
        std::env::consts::OS,
        std::env::var("LIORA_OS_VERSION").unwrap_or_else(|_| "unknown".into()),
        std::env::consts::ARCH,
        std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(0),
    );
    let fut = ctx.ctx.reply(text);
    Box::pin(async move {
        fut.await?;
        Ok(())
    })
}

fn echo<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let text = if ctx.args.is_empty() {
        "echo what?".to_string()
    } else {
        ctx.args.join(" ")
    };
    let fut = ctx.ctx.reply(text);
    Box::pin(async move {
        fut.await?;
        Ok(())
    })
}

pub static PLUGINS: &[Plugin] = &[
    Plugin {
        name: "ping",
        aliases: &[],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: ping,
    },
    Plugin {
        name: "menu",
        aliases: &["help"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: menu,
    },
    Plugin {
        name: "os",
        aliases: &["info-os"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: os,
    },
    Plugin {
        name: "echo",
        aliases: &["msg"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: echo,
    },
];
