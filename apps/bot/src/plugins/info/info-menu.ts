/**
 * @file Menu/Help command handler
 * @module plugins/info/menu
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import os from "node:os";
import { readFile } from "node:fs/promises";
import type { LioraSocket, PluginHandler, SerializedMessage } from "../../types/index.ts";

const CATS = ["downloader", "group", "info", "maker", "owner", "tools"];

const META: Record<string, string> = {
    downloader: "Downloader",
    group: "Group",
    info: "Info",
    maker: "Maker",
    owner: "Owner",
    tools: "Tools",
};

interface HelpEntry {
    help: string[];
    tags: string[];
    owner?: boolean;
    mods?: boolean;
    admin?: boolean;
}

interface PkgInfo {
    name: string;
    version: string;
    type: string;
    license: string;
    author?: { name?: string };
}

const handler: PluginHandler = async (m, { sock, usedPrefix, command, args }) => {
    await global.loading(m, sock);

    try {
        const pkg = await getPkg();
        const help = getHelp();
        const inp = (args[0] || "").toLowerCase();
        const time = new Date().toTimeString().split(" ")[0];

        if (inp === "all") {
            await all(sock, m, help, usedPrefix, time);
            return;
        }

        if (!inp) {
            await main(sock, m, pkg, usedPrefix, time);
            return;
        }

        const idx = parseInt(inp) - 1;
        const cat = !isNaN(idx) && CATS[idx] ? CATS[idx] : inp;

        if (!CATS.includes(cat)) {
            await m.reply(`Invalid category. Use \`${usedPrefix + command}\``);
            return;
        }

        await show(sock, m, help, cat, usedPrefix, time);
        return;
    } catch (e) {
        m.reply(`Error: ${(e as Error).message}`);
    } finally {
        await global.loading(m, sock, true);
    }
};

/**
 * Displays all commands in one message
 */
async function all(
    sock: LioraSocket,
    m: SerializedMessage,
    help: HelpEntry[],
    prefix: string,
    time: string
): Promise<unknown> {
    const cmds = CATS.map((c) => {
        const list = format(help, c, prefix);
        return list.length > 0 ? `\n${META[c]}\n${list.join("\n")}` : "";
    })
        .filter(Boolean)
        .join("\n");

    const txt = ["```", `[${time}] All Commands`, "─".repeat(25), cmds, "```"].join("\n");

    return sock.sendMessage(m.chat, { text: txt }, { quoted: m });
}

/**
 * Displays main interactive menu with plugin statistics
 */
async function main(
    sock: LioraSocket,
    m: SerializedMessage,
    pkg: PkgInfo,
    prefix: string,
    time: string
): Promise<unknown> {
    const upBot = fmt(process.uptime());
    const upSys = fmt(os.uptime());

    const ttf = calculate();

    const category = CATS.map((c, i) => `${i + 1}. ${META[c]}`).join("\n");

    const text = [
        "```",
        `[${time}] Liora`,
        "─".repeat(25),
        `Name    : ${pkg.name}`,
        `Version : ${pkg.version}`,
        `License : ${pkg.license}`,
        `Type    : ${pkg.type}`,
        `Runtime : Node.js ${process.version}`,
        `VPS Up  : ${upSys}`,
        `Bot Up  : ${upBot}`,
        "",
        `Owner   : ${pkg.author?.name || "Naruya Izumi"}`,
        `Social  : https://linkbio.co/naruyaizumi`,
        "─".repeat(25),
        "",
        "Plugin Statistics:",
        `Total Features: ${ttf}`,
        "",
        "Categories:",
        category,
        "",
        `Usage: ${prefix}menu [category]`,
        `Example: ${prefix}menu downloader`,
        "",
        `Type ${prefix}menu all for all commands`,
        "```",
    ].join("\n");

    return sock.sendMessage(m.chat, { text }, { quoted: m });
}

/**
 * Displays commands for a specific category
 */
async function show(
    sock: LioraSocket,
    m: SerializedMessage,
    help: HelpEntry[],
    cat: string,
    prefix: string,
    time: string
): Promise<unknown> {
    const cmds = format(help, cat, prefix);

    const txt =
        cmds.length > 0
            ? [
                  "```",
                  `[${time}] ${META[cat]} Commands`,
                  "─".repeat(25),
                  cmds.join("\n"),
                  "─".repeat(25),
                  `Total: ${cmds.length}`,
                  "```",
              ].join("\n")
            : `No commands for ${META[cat]}`;

    return sock.sendMessage(m.chat, { text: txt }, { quoted: m });
}

handler.help = ["menu"];
handler.tags = ["info"];
handler.command = /^(menu|help)$/i;

export default handler;

/**
 * Calculates total features/commands
 */
function calculate(): number {
    const plugins = Object.values(global.plugins);

    return plugins.reduce((sum, plugin) => {
        return sum + (plugin.help ? plugin.help.length : 0);
    }, 0);
}

/**
 * Formats seconds into human readable time (d, h, m)
 */
function fmt(sec: number): string {
    const m = Math.floor(sec / 60);
    const h = Math.floor(m / 60);
    const d = Math.floor(h / 24);

    return (
        [d && `${d}d`, h % 24 && `${h % 24}h`, m % 60 && `${m % 60}m`].filter(Boolean).join(" ") ||
        "0m"
    );
}

/**
 * Reads and returns package.json data
 */
async function getPkg(): Promise<PkgInfo> {
    try {
        const data = await readFile(new URL("../../../package.json", import.meta.url), "utf8");

        return JSON.parse(data) as PkgInfo;
    } catch {
        return {
            name: "Unknown",
            version: "?",
            type: "?",
            license: "?",
            author: { name: "Unknown" },
        };
    }
}

/**
 * Collects help data from all plugins
 */
function getHelp(): HelpEntry[] {
    return Object.values(global.plugins)
        .filter((p) => !p.disabled)
        .map((p) => ({
            help: [...(p.help || [])],
            tags: [...(p.tags || [])],
            owner: p.owner,
            mods: p.mods,
            admin: p.admin,
        }));
}

/**
 * Formats commands for a specific category
 */
function format(help: HelpEntry[], cat: string, prefix: string): string[] {
    return help
        .filter((p) => p.tags.includes(cat))
        .flatMap((p) =>
            p.help.map((cmd) => {
                const b = p.mods ? " (dev)" : p.owner ? " (owner)" : p.admin ? " (admin)" : "";

                return `- ${prefix + cmd}${b}`;
            })
        );
}
