//! Plugin registry — Stage 3 core. Mirrors the Bun bot's plugin contract:
//! each plugin declares name/aliases, category (menu tag), help entries, a
//! gate (public/owner), group_only, optional custom prefix, and a handler.
//! Media/call/webhook plugins are not ported yet (see
//! docs/architecture/feature-parity-matrix.md); owner eval/exec are
//! intentionally not ported to a message-triggered path.

use crate::commands::{CommandCtx, Gate};
use whatsapp_rust::futures::future::BoxFuture;

pub const CATEGORIES: &[&str] = &["downloader", "group", "info", "maker", "owner", "tools"];

pub struct Plugin {
    pub name: &'static str,
    pub aliases: &'static [&'static str],
    pub category: &'static str,
    pub help: &'static [&'static str],
    pub gate: Gate,
    pub group_only: bool,
    pub prefix: Option<&'static str>,
    pub handler: for<'a> fn(&'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>>,
}

fn reply_text<'a>(ctx: &'a CommandCtx<'a>, text: String) -> BoxFuture<'a, anyhow::Result<()>> {
    let fut = ctx.ctx.reply(text);
    Box::pin(async move {
        fut.await?;
        Ok(())
    })
}

fn ping<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    reply_text(ctx, "pong".to_string())
}

fn menu<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let inp = ctx.args.first().cloned().unwrap_or_default().to_lowercase();
    let text = render_menu(
        if inp.is_empty() {
            None
        } else {
            Some(inp.as_str())
        },
        "/",
    );
    reply_text(ctx, text)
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
    reply_text(ctx, text)
}

fn echo<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let text = if ctx.args.is_empty() {
        "echo what?".to_string()
    } else {
        ctx.args.join(" ")
    };
    reply_text(ctx, text)
}

fn rrs<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let client = ctx.ctx.client.clone();
    let text = futures_block_on_rss();
    let fut = async move {
        let mem = client.memory_report().await;
        let body = format!("{text}\nclient caches: {mem:?}");
        ctx.ctx.reply(body).await?;
        Ok(())
    };
    Box::pin(fut)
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

pub fn format_bytes(bytes: u64) -> String {
    const UNITS: [&str; 5] = ["B", "KB", "MB", "GB", "TB"];
    let mut value = bytes as f64;
    let mut unit = 0;
    while value >= 1024.0 && unit < UNITS.len() - 1 {
        value /= 1024.0;
        unit += 1;
    }
    format!(
        "{:.2$} {}",
        value,
        UNITS[unit],
        if unit > 0 { 2 } else { 0 }
    )
}

/// Pure menu renderer, mirroring info-menu: no input → category list;
/// a category name or 1-based index → that category's commands.
pub fn render_menu(category: Option<&str>, prefix: &str) -> String {
    match category {
        None => {
            let mut out = String::from("*Liora — command menu*\n\nCategories:\n");
            for (i, cat) in CATEGORIES.iter().enumerate() {
                out.push_str(&format!("{}. {}\n", i + 1, cat));
            }
            out.push_str(&format!(
                "\nUse `{prefix}menu <category|number>` for details."
            ));
            out
        }
        Some(inp) => {
            let cat = if let Ok(n) = inp.parse::<usize>() {
                CATEGORIES.get(n.wrapping_sub(1)).copied()
            } else {
                CATEGORIES.iter().find(|c| **c == inp).copied()
            };
            match cat {
                None => format!("Invalid category. Use `{prefix}menu`"),
                Some(cat) => {
                    let mut out = format!("*Category: {cat}*\n");
                    for p in PLUGINS.iter().filter(|p| p.category == cat) {
                        let names = p.help.join("|");
                        out.push_str(&format!("- {prefix}{names}\n"));
                    }
                    out
                }
            }
        }
    }
}

fn subcommand_plugin<'a>(
    ctx: &'a CommandCtx<'a>,
    router: &crate::subcommand::Router,
) -> BoxFuture<'a, anyhow::Result<()>> {
    let sub = ctx.args.first().map(|s| s.to_lowercase());
    let text = match sub.as_deref().and_then(|s| router.find(s)) {
        None => router.help(&format!("{}{}", ctx.used_prefix, ctx.command)),
        Some(entry) => format!(
            "`{}{} {}` requires the live WhatsApp runtime (action not yet ported)",
            ctx.used_prefix, ctx.command, entry.names[0]
        ),
    };
    reply_text(ctx, text)
}

fn msg<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let r = crate::msgaction::msg_actions_router();
    subcommand_plugin(ctx, &r)
}

fn chat<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let r = crate::owner::owner_chat_router();
    subcommand_plugin(ctx, &r)
}

fn group<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let r = crate::group::group_settings_router();
    subcommand_plugin(ctx, &r)
}

fn community<'a>(ctx: &'a CommandCtx<'a>) -> BoxFuture<'a, anyhow::Result<()>> {
    let r = crate::group::community_router();
    subcommand_plugin(ctx, &r)
}

pub static PLUGINS: &[Plugin] = &[
    Plugin {
        name: "ping",
        aliases: &[],
        category: "info",
        help: &["ping"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: ping,
    },
    Plugin {
        name: "menu",
        aliases: &["help"],
        category: "info",
        help: &["menu"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: menu,
    },
    Plugin {
        name: "os",
        aliases: &["info-os"],
        category: "info",
        help: &["os"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: os,
    },
    Plugin {
        name: "rrs",
        aliases: &[],
        category: "info",
        help: &["rrs"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: rrs,
    },
    Plugin {
        name: "echo",
        aliases: &["msg"],
        category: "tools",
        help: &["echo"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: echo,
    },
    Plugin {
        name: "msg",
        aliases: &[],
        category: "tools",
        help: &["msg"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: msg,
    },
    Plugin {
        name: "chat",
        aliases: &[],
        category: "owner",
        help: &["chat"],
        gate: Gate::Owner,
        group_only: false,
        prefix: None,
        handler: chat,
    },
    Plugin {
        name: "group",
        aliases: &["g"],
        category: "group",
        help: &["group"],
        gate: Gate::Public,
        group_only: true,
        prefix: None,
        handler: group,
    },
    Plugin {
        name: "community",
        aliases: &["komunitas", "cm"],
        category: "group",
        help: &["community"],
        gate: Gate::Public,
        group_only: true,
        prefix: None,
        handler: community,
    },
];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bytes_formatting() {
        assert_eq!(format_bytes(0), "0 B");
        assert_eq!(format_bytes(512), "512 B");
        assert_eq!(format_bytes(2048), "2.00 KB");
        assert_eq!(format_bytes(5 * 1024 * 1024), "5.00 MB");
    }

    #[test]
    fn menu_lists_categories_by_default() {
        let out = render_menu(None, ".");
        for c in CATEGORIES {
            assert!(out.contains(c), "missing category {c}");
        }
        assert!(out.contains(".menu <category|number>"));
    }

    #[test]
    fn menu_category_by_name_and_index() {
        let by_name = render_menu(Some("info"), "/");
        assert!(by_name.contains("/ping"));
        assert!(by_name.contains("/menu"));
        assert!(!by_name.contains("/echo"));
        let by_index = render_menu(Some("3"), "/"); // info
        assert_eq!(by_name, by_index);
        assert!(render_menu(Some("nope"), "/").contains("Invalid category"));
    }
}
