/**
 * @file Chat management, blocking, presence and privacy
 * @module plugins/owner/chat
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { jidOf, pick, required, subcommandPlugin, userOf } from "#lib/subcommand";
import type { SubcommandEntry } from "#lib/subcommand";
import { setTimeout as sleep } from "node:timers/promises";
import type { LioraSocket, PluginContext, SerializedMessage } from "../../types/index.ts";

const MUTE_MS = { "8h": 28_800_000, "1w": 604_800_000, always: 3_153_600_000_000 };
const TIMERS = { off: 0, "24h": 86_400, "7d": 604_800, "90d": 7_776_000 };

const PRIVACY: Record<string, [string, string[]]> = {
    last: ["updateLastSeenPrivacy", ["all", "contacts", "contact_blacklist", "none"]],
    online: ["updateOnlinePrivacy", ["all", "match_last_seen"]],
    photo: ["updateProfilePicturePrivacy", ["all", "contacts", "contact_blacklist", "none"]],
    status: ["updateStatusPrivacy", ["all", "contacts", "contact_blacklist", "none"]],
    receipts: ["updateReadReceiptsPrivacy", ["all", "none"]],
    groupadd: ["updateGroupsAddPrivacy", ["all", "contacts", "contact_blacklist"]],
};

const confirmed = (value: string): string => {
    if (!/(^|\s)confirm$/.test(value)) throw new Error("Add confirm at the end to do this");
    return value.replace(/\s*confirm$/, "");
};

type ChatRun = (
    ctx: PluginContext & { m: SerializedMessage; value: string }
) => Promise<void> | void;

const onChat =
    (
        done: string,
        action: (sock: LioraSocket, jid: string, value: string) => Promise<unknown>
    ): ChatRun =>
    async ({ m, sock, value }) => {
        await action(sock, jidOf(value, m.chat), value);
        await m.reply(done);
    };

const commands: SubcommandEntry[] = [
    { names: ["archive"], run: onChat("Archived", (s, jid) => s.chats.archive(jid, true)) },
    { names: ["unarchive"], run: onChat("Unarchived", (s, jid) => s.chats.archive(jid, false)) },
    { names: ["pin"], run: onChat("Pinned", (s, jid) => s.chats.pin(jid, true)) },
    { names: ["unpin"], run: onChat("Unpinned", (s, jid) => s.chats.pin(jid, false)) },
    { names: ["read"], run: onChat("Marked read", (s, jid) => s.chats.read(jid, true)) },
    { names: ["unread"], run: onChat("Marked unread", (s, jid) => s.chats.read(jid, false)) },
    {
        names: ["mute"],
        usage: "<8h|1w|always> [chat]",
        run: async ({ m, sock, value }) => {
            const [length, target = ""] = value.split(/\s+/);
            await sock.chats.mute(jidOf(target, m.chat), pick(MUTE_MS, length));
            await m.reply(`Muted ${length}`);
        },
    },
    { names: ["unmute"], run: onChat("Unmuted", (s, jid) => s.chats.mute(jid, null)) },
    {
        names: ["clear"],
        usage: "[chat] confirm",
        run: async ({ m, sock, value }) => {
            await sock.chats.clear(jidOf(confirmed(value), m.chat));
            await m.reply("Cleared");
        },
    },
    {
        names: ["delete"],
        usage: "[chat] confirm",
        run: async ({ m, sock, value }) => {
            const jid = jidOf(confirmed(value), m.chat);
            await m.reply("Deleting this chat");
            await sock.chats.remove(jid);
        },
    },
    {
        names: ["timer"],
        usage: "off|24h|7d|90d",
        run: async ({ m, sock, value }) => {
            await sock.chats.ephemeral(m.chat, pick(TIMERS, value));
            await m.reply(`Disappearing messages: ${value}`);
        },
    },
    {
        names: ["block"],
        usage: "<number|@|reply>",
        run: async ({ m, sock, value }) => {
            const jid = m.mentionedJid[0] || m.quoted?.sender || jidOf(value, "");
            await sock.updateBlockStatus(required(jid, "a user"), "block");
            await m.reply("Blocked");
        },
    },
    {
        names: ["unblock"],
        usage: "<number|@|reply>",
        run: async ({ m, sock, value }) => {
            const jid = m.mentionedJid[0] || m.quoted?.sender || jidOf(value, "");
            await sock.updateBlockStatus(required(jid, "a user"), "unblock");
            await m.reply("Unblocked");
        },
    },
    {
        names: ["blocklist"],
        run: async ({ m, sock }) => {
            const list = (await sock.fetchBlocklist()).filter((x): x is string => Boolean(x));
            await m.reply(list.map(userOf).join("\n") || "Nobody is blocked");
        },
    },
    {
        names: ["presence"],
        usage: "<number|@>",
        run: async ({ m, sock, value }) => {
            const jid = m.mentionedJid[0] || jidOf(value, m.chat);
            await sock.presenceSubscribe(jid);
            await sleep(3000);
            const entries = Object.values(
                (sock.presenceOf(jid) || {}) as Record<string, { lastKnownPresence?: string }>
            );
            const state = entries.map((e) => e.lastKnownPresence).join(", ");
            await m.reply(state || "No presence received, it may be hidden by privacy settings");
        },
    },
    {
        names: ["privacy"],
        usage: "[last|online|photo|status|receipts|groupadd <value>]",
        run: async ({ m, sock, value }) => {
            if (!value) {
                const settings = await sock.fetchPrivacySettings(true);
                await m.reply(
                    Object.entries(settings)
                        .map(([name, setting]) => `${name}: ${setting}`)
                        .join("\n")
                );
                return;
            }
            const [name, setting] = value.split(/\s+/);
            const [method, allowed] = pick(PRIVACY, name);
            if (!allowed.includes(setting)) throw new Error(`Use ${allowed.join(" / ")}`);
            await (sock as unknown as Record<string, (value: string) => Promise<unknown>>)[method](
                setting
            );
            await m.reply(`Privacy ${name}: ${setting}`);
        },
    },
    {
        names: ["info"],
        run: async ({ m, sock, value }) => {
            const jid = jidOf(value, m.chat);
            const chat = sock.store.chat(jid);
            await m.reply(
                [
                    jid,
                    `archived: ${chat?.archived ? "yes" : "no"}`,
                    `pinned: ${chat?.pinned ? "yes" : "no"}`,
                    `muted: ${chat?.mute_until ? "yes" : "no"}`,
                    `unread: ${chat?.unread ?? 0}`,
                ].join("\n")
            );
        },
    },
];

export default subcommandPlugin("Chat Commands", commands, {
    help: ["chat"],
    tags: ["owner"],
    command: /^chat$/i,
    owner: true,
});
