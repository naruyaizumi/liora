/**
 * @file Subcommand routing, permissions and participant helpers
 * @module lib/subcommand
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { getBinaryNodeChild } from "baileys";

const NEEDS = {
    owner: ["owner"],
    member: ["group"],
    admin: ["group", "admin"],
    manage: ["group", "botAdmin", "admin"],
    any: [],
};

export async function permitted(rule, m, ctx) {
    const need = typeof rule === "function" ? rule(m, ctx) : rule;
    const passed = {
        owner: ctx.isOwner,
        group: m.isGroup,
        admin: ctx.isAdmin,
        botAdmin: ctx.isBotAdmin,
    };
    const missing = NEEDS[need].find((type) => !passed[type]);
    if (!missing) return true;
    await global.dfail(missing, m, ctx.sock);
    return false;
}

export function createRouter(title, commands) {
    const index = new Map();
    for (const entry of commands) {
        for (const name of entry.names) index.set(name, entry);
    }

    const help = (prefix) =>
        `*${title}*\n\n` +
        commands
            .map(({ names, usage }) => {
                const alias = names.length > 1 ? ` (${names.slice(1).join(", ")})` : "";
                return `• ${prefix} ${names[0]}${usage ? ` ${usage}` : ""}${alias}`;
            })
            .join("\n");

    return { find: (name) => index.get(name), help };
}

export const restOf = (text) => text.replace(/^\s*\S+\s+\S+\s*/, "").trim();

export function subcommandPlugin(title, commands, meta) {
    const router = createRouter(title, commands);

    const handler = async (m, ctx) => {
        const entry = router.find((ctx.args[0] || "").toLowerCase());
        if (!entry) return m.reply(router.help(ctx.usedPrefix + ctx.command));
        if (entry.need && !(await permitted(entry.need, m, ctx))) return;

        try {
            await entry.run({ ...ctx, m, value: restOf(m.text) });
        } catch (e) {
            await m.reply(`Error: ${e.message}`);
        }
    };

    return Object.assign(handler, meta);
}

export const required = (value, what) => {
    if (!value) throw new Error(`Provide ${what}`);
    return value;
};

export const pick = (map, value) => {
    if (!Object.hasOwn(map, value)) throw new Error(`Use ${Object.keys(map).join(" / ")}`);
    return map[value];
};

export function jidOf(value, fallback) {
    const jid = value.match(/[\w.-]+@(g\.us|s\.whatsapp\.net|lid|newsletter)\b/)?.[0];
    if (jid) return jid;
    const digits = value.replace(/[^0-9]/g, "");
    return digits.length >= 7 ? `${digits}@s.whatsapp.net` : fallback;
}

export const idsOf = (p) => [p?.id, p?.lid, p?.phoneNumber].filter(Boolean);

export const userOf = (jid) => jid.split("@")[0];

export const findMember = (participants, jid) =>
    participants?.find((p) => idsOf(p).includes(jid));

export async function parseTargets(m, value, participants, sock) {
    if (m.mentionedJid?.length) return [...new Set(m.mentionedJid)];

    const numbers = value
        .split(",")
        .map((part) => part.replace(/[^0-9]/g, ""))
        .filter((num) => num.length >= 5);

    if (!numbers.length) return m.quoted?.sender ? [m.quoted.sender] : [];

    return Promise.all(
        numbers.map(async (num) => {
            const member = participants?.find((p) => idsOf(p).some((id) => userOf(id) === num));
            if (member) return member.id;
            const jid = `${num}@s.whatsapp.net`;
            try {
                return (await sock.signalRepository?.lidMapping?.getLIDForPN?.(jid)) || jid;
            } catch (e) {
                global.logger?.debug({ jid, error: e.message }, "LID lookup failed, using number");
                return jid;
            }
        })
    );
}

export const inviteCodeOf = (value = "") =>
    value.match(/chat\.whatsapp\.com\/(?:invite\/)?([\w-]+)/)?.[1] ||
    value.match(/^\s*([\w-]{18,})\s*$/)?.[1];

export function sendResults(sock, m, verb, results) {
    const lines = results.map(({ jid, status }) =>
        status === "200"
            ? `${verb}: @${userOf(jid)}`
            : `Failed (${status}): ${jid ? `@${userOf(jid)}` : "?"}`
    );
    return sock.sendMessage(
        m.chat,
        {
            text: lines.join("\n") || "No result",
            mentions: results.map((r) => r.jid).filter(Boolean),
        },
        { quoted: m }
    );
}

export async function inviteBlocked(sock, groupJid, subject, results, community = false) {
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
            });
            sent++;
        } catch (e) {
            global.logger?.warn({ jid: result.jid, error: e.message }, "Invite not sent");
        }
    }

    return sent;
}
