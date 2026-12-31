/**
 * @file Subcommand routing, permissions and participant helpers
 * @module lib/subcommand
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { getBinaryNodeChild } from "baileys";
import type { AnyMessageContent, BinaryNode } from "baileys";
import type { LioraSocket, PluginContext, SerializedMessage } from "../types/index.ts";

type NeedType = "owner" | "group" | "admin" | "botAdmin";

const NEEDS: Record<string, NeedType[]> = {
    owner: ["owner"],
    member: ["group"],
    admin: ["group", "admin"],
    manage: ["group", "botAdmin", "admin"],
    any: [],
};

type PermissionContext = PluginContext;

export async function permitted(
    rule: string | ((m: SerializedMessage, ctx: PermissionContext) => string),
    m: SerializedMessage,
    ctx: PermissionContext
): Promise<boolean> {
    const need = typeof rule === "function" ? rule(m, ctx) : rule;
    const passed: Record<string, unknown> = {
        owner: ctx.isOwner,
        group: m.isGroup,
        admin: ctx.isAdmin,
        botAdmin: ctx.isBotAdmin,
    };
    const required = NEEDS[need] ?? [];
    const missing = required.find((type) => !passed[type]);
    if (!missing) return true;
    await global.dfail(missing, m, ctx.sock);
    return false;
}

export interface SubcommandEntry<C = PluginContext & { m: SerializedMessage; value: string }> {
    names: string[];
    usage?: string;
    need?: string | ((m: SerializedMessage, ctx: PermissionContext) => string);
    run: (ctx: C) => Promise<void> | void;
}

export interface Router<C = PluginContext & { m: SerializedMessage; value: string }> {
    find: (name: string) => SubcommandEntry<C> | undefined;
    help: (prefix: string) => string;
}

export function createRouter<C = PluginContext & { m: SerializedMessage; value: string }>(
    title: string,
    commands: SubcommandEntry<C>[]
): Router<C> {
    const index = new Map<string, SubcommandEntry<C>>();
    for (const entry of commands) {
        for (const name of entry.names) index.set(name, entry);
    }

    const help = (prefix: string): string =>
        `*${title}*\n\n` +
        commands
            .map(({ names, usage }) => {
                const alias = names.length > 1 ? ` (${names.slice(1).join(", ")})` : "";
                return `• ${prefix} ${names[0]}${usage ? ` ${usage}` : ""}${alias}`;
            })
            .join("\n");

    return { find: (name) => index.get(name), help };
}

export const restOf = (text: string): string => text.replace(/^\s*\S+\s+\S+\s*/, "").trim();

export function subcommandPlugin<T extends object>(
    title: string,
    commands: SubcommandEntry[],
    meta: T
): ((m: SerializedMessage, ctx: PluginContext) => Promise<void>) & T {
    const router = createRouter(title, commands);

    const handler = async (m: SerializedMessage, ctx: PluginContext): Promise<void> => {
        const entry = router.find((ctx.args[0] || "").toLowerCase());
        if (!entry) {
            await m.reply(router.help(ctx.usedPrefix + ctx.command));
            return;
        }
        if (entry.need && !(await permitted(entry.need, m, ctx as PermissionContext))) return;

        try {
            await entry.run({ ...ctx, m, value: restOf(m.text) });
        } catch (e) {
            await m.reply(`Error: ${(e as Error).message}`);
        }
    };

    return Object.assign(handler, meta);
}

export function required<T>(value: T | null | undefined, what: string): T {
    if (!value) throw new Error(`Provide ${what}`);
    return value;
}

export function pick<T>(map: Record<string, T>, value: string): T {
    if (!Object.hasOwn(map, value)) throw new Error(`Use ${Object.keys(map).join(" / ")}`);
    return map[value];
}

export function jidOf(value: string, fallback: string): string {
    const jid = value.match(/[\w.-]+@(g\.us|s\.whatsapp\.net|lid|newsletter)\b/)?.[0];
    if (jid) return jid;
    const digits = value.replace(/[^0-9]/g, "");
    return digits.length >= 7 ? `${digits}@s.whatsapp.net` : fallback;
}

export interface ParticipantLike {
    id?: string | null;
    lid?: string | null;
    phoneNumber?: string | null;
}

export const idsOf = (p: ParticipantLike | null | undefined): string[] =>
    [p?.id, p?.lid, p?.phoneNumber].filter((x): x is string => Boolean(x));

export const userOf = (jid: string): string => jid.split("@")[0];

export function findMember<T extends ParticipantLike>(
    participants: T[] | null | undefined,
    jid: string
): T | undefined {
    return participants?.find((p) => idsOf(p).includes(jid));
}

export async function parseTargets(
    m: SerializedMessage,
    value: string,
    participants: ParticipantLike[] | null | undefined,
    sock: LioraSocket
): Promise<string[]> {
    if (m.mentionedJid?.length) return [...new Set(m.mentionedJid)];

    const numbers = value
        .split(",")
        .map((part) => part.replace(/[^0-9]/g, ""))
        .filter((num) => num.length >= 5);

    if (!numbers.length) return m.quoted?.sender ? [m.quoted.sender] : [];

    return Promise.all(
        numbers.map(async (num) => {
            const member = participants?.find((p) => idsOf(p).some((id) => userOf(id) === num));
            if (member?.id) return member.id;
            const jid = `${num}@s.whatsapp.net`;
            try {
                return (await sock.signalRepository?.lidMapping?.getLIDForPN?.(jid)) || jid;
            } catch (e) {
                global.logger?.debug(
                    { jid, error: (e as Error).message },
                    "LID lookup failed, using number"
                );
                return jid;
            }
        })
    );
}

export const inviteCodeOf = (value = ""): string | undefined =>
    value.match(/chat\.whatsapp\.com\/(?:invite\/)?([\w-]+)/)?.[1] ||
    value.match(/^\s*([\w-]{18,})\s*$/)?.[1];

export interface TargetResult {
    jid?: string | null;
    status?: string;
    content?: BinaryNode;
}

export function sendResults(
    sock: LioraSocket,
    m: SerializedMessage,
    verb: string,
    results: TargetResult[]
): Promise<unknown> {
    const lines = results.map(({ jid, status }) =>
        status === "200"
            ? `${verb}: @${userOf(jid as string)}`
            : `Failed (${status}): ${jid ? `@${userOf(jid)}` : "?"}`
    );
    return sock.sendMessage(
        m.chat,
        {
            text: lines.join("\n") || "No result",
            mentions: results.map((r) => r.jid).filter((x): x is string => Boolean(x)),
        } as AnyMessageContent,
        { quoted: m }
    );
}

export async function inviteBlocked(
    sock: LioraSocket,
    groupJid: string,
    subject: string,
    results: TargetResult[],
    community = false
): Promise<number> {
    let sent = 0;

    for (const result of results) {
        if (result.status !== "403" || !result.jid) continue;

        const request = getBinaryNodeChild(result.content, "add_request");
        const inviteCode = request?.attrs.code;
        const inviteExpiration = Number(request?.attrs.expiration);
        if (!inviteCode || !inviteExpiration) continue;

        try {
            await sock.sendMessage(result.jid, {
                groupInvite: {
                    jid: groupJid,
                    subject,
                    inviteCode,
                    inviteExpiration,
                    text: community ? "Join my WhatsApp community" : "Join my WhatsApp group",
                },
            } as AnyMessageContent);
            sent++;
        } catch (e) {
            global.logger?.warn(
                { jid: result.jid, error: (e as Error).message },
                "Invite not sent"
            );
        }
    }

    return sent;
}
