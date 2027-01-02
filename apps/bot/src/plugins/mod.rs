//! Plugin contract, registry, and menu rendering.
//!
//! Architecture: this module owns *registration and metadata only*. Handler
//! implementations live in per-category submodules (`info`, `tools`, `groups`,
//! `owner`), so adding a plugin never touches unrelated core modules.
//! Media/call/webhook plugins are live-only (see
//! docs/architecture/feature-parity-matrix.md); owner eval/exec are
//! intentionally not ported to a message-triggered path.

pub mod download;
pub mod groups;
pub mod info;
pub mod maker;
pub mod owner;
pub mod tools;

use crate::commands::{CommandCtx, Gate};
use whatsapp_rust::futures::future::BoxFuture;

pub const CATEGORIES: &[&str] = &["downloader", "group", "info", "maker", "owner", "tools"];

/// The plugin contract: identity (name/aliases), menu metadata (category/help),
/// permission gate, group restriction, optional custom prefix, and the handler.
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

/// Shared reply helper for text-only handlers.
pub(crate) fn reply_text<'a>(
    ctx: &'a CommandCtx<'a>,
    text: String,
) -> BoxFuture<'a, anyhow::Result<()>> {
    let fut = ctx.ctx.reply(text);
    Box::pin(async move {
        fut.await?;
        Ok(())
    })
}

/// Shared handler for subcommand-table plugins: unknown/empty subcommand shows
/// Bun-parity help; known subcommands report that the action is live-only.
pub(crate) fn subcommand_plugin<'a>(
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

/// Full plugin registry. Registration, command definitions, and permissions
/// are declared here; execution lives in the per-category handler modules.
pub static PLUGINS: &[Plugin] = &[
    Plugin {
        name: "ping",
        aliases: &[],
        category: "info",
        help: &["ping"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: info::ping,
    },
    Plugin {
        name: "menu",
        aliases: &["help"],
        category: "info",
        help: &["menu"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: info::menu,
    },
    Plugin {
        name: "os",
        aliases: &["info-os"],
        category: "info",
        help: &["os"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: info::os,
    },
    Plugin {
        name: "rrs",
        aliases: &[],
        category: "info",
        help: &["rrs"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: info::rrs,
    },
    Plugin {
        name: "echo",
        aliases: &[],
        category: "tools",
        help: &["echo"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: tools::echo,
    },
    Plugin {
        name: "msg",
        aliases: &[],
        category: "tools",
        help: &["msg"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: tools::msg,
    },
    Plugin {
        name: "chat",
        aliases: &[],
        category: "owner",
        help: &["chat"],
        gate: Gate::Owner,
        group_only: false,
        prefix: None,
        handler: owner::chat,
    },
    Plugin {
        name: "group",
        aliases: &["g"],
        category: "group",
        help: &["group"],
        gate: Gate::Public,
        group_only: true,
        prefix: None,
        handler: groups::group,
    },
    Plugin {
        name: "community",
        aliases: &["komunitas", "cm"],
        category: "group",
        help: &["community"],
        gate: Gate::Public,
        group_only: true,
        prefix: None,
        handler: groups::community,
    },
    Plugin {
        name: "hidetag",
        aliases: &["ht", "h"],
        category: "group",
        help: &["hidetag"],
        gate: Gate::Public,
        group_only: true,
        prefix: None,
        handler: groups::hidetag,
    },
    Plugin {
        name: "sticker",
        aliases: &["s", "stic"],
        category: "maker",
        help: &["sticker"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: maker::sticker,
    },
    Plugin {
        name: "download",
        aliases: &["dl"],
        category: "downloader",
        help: &["download"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: download::download,
    },
    Plugin {
        name: "play",
        aliases: &["p"],
        category: "downloader",
        help: &["play"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: download::play,
    },
    Plugin {
        name: "stalk",
        aliases: &[],
        category: "tools",
        help: &["stalk"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: tools::stalk,
    },
    Plugin {
        name: "tourl",
        aliases: &["url", "upload"],
        category: "tools",
        help: &["tourl"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: tools::tourl,
    },
    Plugin {
        name: "tool",
        aliases: &["to"],
        category: "tools",
        help: &["tool"],
        gate: Gate::Public,
        group_only: false,
        prefix: None,
        handler: tools::tool,
    },
    Plugin {
        name: "file",
        aliases: &["f"],
        category: "owner",
        help: &["file"],
        gate: Gate::Owner,
        group_only: false,
        prefix: None,
        handler: owner::file,
    },
    Plugin {
        name: "story",
        aliases: &["st", "sw"],
        category: "owner",
        help: &["story"],
        gate: Gate::Owner,
        group_only: false,
        prefix: None,
        handler: owner::story,
    },
    Plugin {
        name: "call",
        aliases: &[],
        category: "owner",
        help: &["call"],
        gate: Gate::Owner,
        group_only: false,
        prefix: None,
        handler: owner::call,
    },
];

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

    #[test]
    fn registry_covers_all_bun_commands_with_gates() {
        // (command, owner-gated, group-only) — mirrors the Bun handler flags.
        let expected: &[(&str, bool, bool)] = &[
            ("ping", false, false),
            ("menu", false, false),
            ("os", false, false),
            ("rrs", false, false),
            ("echo", false, false),
            ("msg", false, false),
            ("stalk", false, false),
            ("tourl", false, false),
            ("tool", false, false),
            ("hidetag", false, true),
            ("group", false, true),
            ("community", false, true),
            ("sticker", false, false),
            ("download", false, false),
            ("play", false, false),
            ("file", true, false),
            ("story", true, false),
            ("call", true, false),
            ("chat", true, false),
        ];
        for (name, owner, group_only) in expected {
            let p = PLUGINS
                .iter()
                .find(|p| p.name == *name)
                .unwrap_or_else(|| panic!("missing plugin {name}"));
            assert_eq!(p.gate == Gate::Owner, *owner, "gate mismatch for {name}");
            assert_eq!(p.group_only, *group_only, "group_only mismatch for {name}");
        }
        assert_eq!(PLUGINS.len(), expected.len());
    }

    #[test]
    fn msg_alias_not_shadowed_by_echo() {
        // `msg` must resolve to the subcommand plugin, not echo's old alias.
        let first = PLUGINS
            .iter()
            .find(|p| p.name == "msg" || p.aliases.contains(&"msg"))
            .unwrap();
        assert_eq!(first.name, "msg");
    }
}
