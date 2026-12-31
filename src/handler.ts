/**
 * @file WhatsApp message handler and command processor
 * @module core/handler
 * @description Main command handler for Liora bot - processes incoming messages,
 * validates permissions, executes plugins, and manages command routing.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { smsg } from "#core/message/wrap";
import { isDuplicate, isReadable, isStale, moderate, startTyping } from "#core/message/filter";
import { isOwner as matchOwner } from "#lib/owner";
import { join } from "node:path";
import type { BaileysEventMap, GroupMetadata, GroupParticipant } from "baileys";
import type { LioraSocket, PrefixMatch, PluginContext, SerializedMessage } from "./types/index.ts";

type ChatUpdate = BaileysEventMap["messages.upsert"];
type PrefixRule = string | RegExp | (string | RegExp)[];

const CMD_PREFIX_RE = /^[/!.]/;
const PLUGIN_DIR = join(import.meta.dirname, "plugins");

const safe = async (fn: () => unknown, fallback: unknown = undefined): Promise<unknown> => {
    try {
        return await fn();
    } catch {
        return fallback;
    }
};

const parsePrefix = (
    connPrefix: PrefixRule | undefined,
    pluginPrefix: PrefixRule | undefined
): PrefixRule => {
    if (pluginPrefix) return pluginPrefix;
    if (connPrefix) return connPrefix;
    return CMD_PREFIX_RE;
};

const matchPrefix = (prefix: PrefixRule, text: string): PrefixMatch[] => {
    if (prefix instanceof RegExp) {
        return [[prefix.exec(text), prefix]];
    }

    if (Array.isArray(prefix)) {
        return prefix.map((p): PrefixMatch => {
            const re =
                p instanceof RegExp
                    ? p
                    : new RegExp(`^${p.replace(/[|\\{}()[\]^$+*?.]/g, "\\$&")}`);
            return [re.exec(text), re];
        });
    }

    if (typeof prefix === "string") {
        const escaped = prefix.replace(/[^a-zA-Z0-9_-]/g, "\\$&");
        const regex = new RegExp(`^${escaped}`, "i");
        return [[regex.exec(text), regex]];
    }

    return [[null, new RegExp("")]];
};

const testRule = (cmd: string, rule: string | RegExp | undefined): boolean => {
    if (!(rule instanceof RegExp)) return rule === cmd;
    rule.lastIndex = 0;
    return rule.test(cmd);
};

const isCmdMatch = (cmd: string, rule: string | RegExp | RegExp[] | undefined): boolean =>
    Array.isArray(rule) ? rule.some((r) => testRule(cmd, r)) : testRule(cmd, rule);

const getGroupMetadata = async (
    sock: LioraSocket,
    chat: string
): Promise<Partial<GroupMetadata>> => {
    try {
        return (await sock.getGroup(chat)) || {};
    } catch {
        return {};
    }
};

const indexParticipants = (participants: GroupParticipant[]): Map<string, GroupParticipant> => {
    const map = new Map<string, GroupParticipant>();
    for (const p of participants) {
        for (const id of [p.id, p.lid, p.phoneNumber]) {
            if (id) map.set(id, p);
        }
    }
    return map;
};

interface PrintSocket {
    decodeJid: (jid: string) => string | null;
    getName: (jid?: string | null) => Promise<string>;
}

async function printMessage(
    m: SerializedMessage,
    sock: PrintSocket = {
        decodeJid: (id) => id,
        getName: async () => "Unknown",
    }
): Promise<void> {
    try {
        if (!m || !m.sender || !m.chat || !m.mtype) return;

        const sender = sock.decodeJid(m.sender);
        const chat = sock.decodeJid(m.chat);
        const user = (await sock.getName(sender)) || "Unknown";

        const getIdFormat = (id: string | null | undefined) => {
            if (id?.endsWith("@lid")) return "LID";
            if (id?.endsWith("@s.whatsapp.net")) return "PN";
            if (id?.startsWith("@")) return "Username";
            return "Unknown";
        };

        const getChatContext = (id: string | null | undefined) => {
            if (id?.endsWith("@g.us")) return "Group";
            if (id?.endsWith("@broadcast")) return "Broadcast";
            if (id?.endsWith("@newsletter")) return "Channel";
            if (id?.endsWith("@lid") || id?.endsWith("@s.whatsapp.net")) return "Private";
            return "Unknown";
        };

        const rawText = m.text?.trim() || "";
        const prefixMatch = rawText.match(/^([/!.])\s*(\S+)/);
        const prefix = m.prefix || (prefixMatch ? prefixMatch[1] : null);
        const command = m.command || (prefixMatch ? prefixMatch[2] : null);
        if (!prefix || !command) return;

        const cmd = `${prefix}${command}`;
        const idFormat = getIdFormat(sender);
        const chatContext = getChatContext(chat);

        global.logger.info(
            {
                user: user,
                sender: sender,
                idFormat: idFormat,
                chatContext: chatContext,
            },
            `${cmd} executed`
        );
    } catch (e) {
        const err = e as Error;
        global.logger?.debug({ error: err?.message }, "Command log failed");
    }
}

async function processMessage(
    this: LioraSocket,
    m: SerializedMessage,
    chatUpdate: ChatUpdate
): Promise<void> {
    if (!m || m.isBaileys || m.fromMe) return;

    const alt = m.key?.participant ? m.key.participantAlt : m.key?.remoteJidAlt;
    const isOwner = await matchOwner(this, [m.sender, alt]);

    let groupMetadata: Partial<GroupMetadata> = {};
    let participants: GroupParticipant[] = [];
    let user: Partial<GroupParticipant> = {};
    let bot: Partial<GroupParticipant> = {};
    let isRAdmin = false;
    let isAdmin = false;
    let isBotAdmin = false;

    if (m.isGroup) {
        groupMetadata = await getGroupMetadata(this, m.chat);
        participants = groupMetadata?.participants || [];

        const index = indexParticipants(participants);
        const botIds = [this.user?.lid, this.user?.id]
            .filter((id): id is string => Boolean(id))
            .map((id) => this.decodeJid(id));

        user = index.get(m.sender) || {};
        bot = botIds.map((id) => (id ? index.get(id) : undefined)).find(Boolean) || {};
        isRAdmin = user?.admin === "superadmin";
        isAdmin = isRAdmin || user?.admin === "admin";
        isBotAdmin = bot?.admin === "admin" || bot?.admin === "superadmin";
    }

    const rights = { user, isAdmin, isOwner, isBotAdmin };
    if (await moderate(this, this.store, m, rights)) return;

    if (global.config.self && !isOwner) return;

    for (const name in global.plugins) {
        const plugin = global.plugins[name];
        if (!plugin || plugin.disabled) continue;

        const __filename = join(PLUGIN_DIR, name);

        if (typeof plugin.all === "function") {
            try {
                await plugin.all.call(this, m, {
                    chatUpdate,
                    __dirname: PLUGIN_DIR,
                    __filename,
                });
            } catch (e) {
                const err = e as Error;
                global.logger.error({ plugin: name, error: err?.message }, "Plugin all() error");
            }
        }

        if (typeof plugin !== "function") continue;

        const prefix = parsePrefix(this.prefix, plugin.customPrefix);
        const body = typeof m.text === "string" ? m.text : "";
        const match = matchPrefix(prefix, body).find((p) => p[0]);

        let usedPrefix: string;
        if ((usedPrefix = (match?.[0] || "")[0])) {
            const noPrefix = body.replace(usedPrefix, "");
            const parts = noPrefix.trim().split(/\s+/);
            const [rawCmd, ...argsArr] = parts;
            const command = (rawCmd || "").toLowerCase();
            const text = parts.slice(1).join(" ");

            if (!isCmdMatch(command, plugin.command)) continue;

            m.plugin = name;

            const fail = async (type: string) => {
                try {
                    await (plugin.fail || global.dfail)(type, m, this);
                } catch (e) {
                    const err = e as Error;
                    global.logger.warn({ type, error: err?.message }, "Failure notice not sent");
                }
            };

            if (plugin.owner && !isOwner) {
                await fail("owner");
                continue;
            }

            if (plugin.group && !m.isGroup) {
                await fail("group");
                continue;
            }

            if (plugin.botAdmin && !isBotAdmin) {
                await fail("botAdmin");
                continue;
            }

            if (plugin.admin && !isAdmin) {
                await fail("admin");
                continue;
            }

            const extra: PluginContext = {
                match,
                usedPrefix,
                noPrefix,
                args: argsArr,
                command,
                text,
                sock: this,
                participants,
                groupMetadata,
                user,
                bot,
                isOwner,
                isRAdmin,
                isAdmin,
                isBotAdmin,
                chatUpdate,
                __dirname: PLUGIN_DIR,
                __filename,
            };

            const stopTyping = global.config.autoTyping && startTyping(this, m.chat);

            try {
                await plugin.call(this, m, extra);
            } catch (e) {
                const err = e as Error;
                global.logger.error(
                    { plugin: name, command, error: err?.message, stack: err?.stack },
                    "Plugin error"
                );
                await safe(() => m.reply("Something went wrong."));
            } finally {
                if (stopTyping) stopTyping();
            }

            break;
        }
    }

    await safe(() => printMessage(m, this));
}

export async function handler(this: LioraSocket, update: unknown): Promise<void> {
    const chatUpdate = update as ChatUpdate;
    const messages = chatUpdate?.messages;
    if (!messages?.length) return;

    const fresh: SerializedMessage[] = [];
    const unread: ChatUpdate["messages"][number]["key"][] = [];

    for (const raw of messages) {
        try {
            const m = smsg(this, raw);
            if (!m || isDuplicate(this.store, m)) continue;

            if (isReadable(m, { status: global.config.autoReadStatus })) unread.push(m.key);
            if (!isStale(m, chatUpdate.type)) fresh.push(m);
        } catch (e) {
            const err = e as Error;
            global.logger.error({ error: err?.message, stack: err?.stack }, "Handler error");
        }
    }

    if (global.config.autoRead && unread.length) {
        this.readMessages(unread).catch((e: Error) => {
            global.logger.warn({ error: e?.message }, "Messages not marked as read");
        });
    }

    for (const m of fresh) {
        try {
            await processMessage.call(this, m, chatUpdate);
        } catch (e) {
            const err = e as Error;
            global.logger.error({ error: err?.message, stack: err?.stack }, "Handler error");
        }
    }
}
