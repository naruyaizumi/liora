/**
 * @file Community management command handler
 * @module plugins/group/community
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import {
    createRouter,
    findMember,
    idsOf,
    inviteBlocked,
    inviteCodeOf,
    parseTargets,
    permitted,
    restOf,
    sendResults,
    userOf,
} from "#lib/subcommand";
import type { SubcommandEntry } from "#lib/subcommand";
import type { GroupMetadata } from "baileys";
import type {
    LioraSocket,
    PluginContext,
    PluginHandler,
    SerializedMessage,
} from "../../types/index.ts";

const MAX_LIST_CHARS = 4000;
const TIMERS = { off: 0, "24h": 86_400, "7d": 604_800, "90d": 7_776_000 };
const GROUP_JID = /[\d-]+@g\.us/;

type CommunityCtx = PluginContext & {
    m: SerializedMessage;
    value: string;
    flag?: string;
    community: string;
    meta: GroupMetadata;
};

const required = <T>(value: T | null | undefined, what: string): T => {
    if (!value) throw new Error(`Provide ${what}`);
    return value;
};

const pick = <T>(map: Record<string, T>, value: string): T => {
    if (!Object.hasOwn(map, value)) throw new Error(`Use ${Object.keys(map).join(" / ")}`);
    return map[value];
};

const resolveCommunity = ({
    groupMetadata,
    m,
    flag,
}: {
    groupMetadata: Partial<GroupMetadata>;
    m: SerializedMessage;
    flag?: string;
}): string => {
    const current = groupMetadata?.isCommunity ? m.chat : groupMetadata?.linkedParent;
    return required(flag || current, "c=<community id>, or use this inside a community group");
};

const authorize = async (
    entry: { need?: string | ((m: SerializedMessage, ctx: PluginContext) => string) },
    ctx: CommunityCtx
): Promise<GroupMetadata | null> => {
    const { m, sock, isOwner, community } = ctx;
    const meta = await sock.communityMetadata(community);
    const alt = m.key?.participant ? m.key.participantAlt : m.key?.remoteJidAlt;
    const senderIds = [m.sender, alt && sock.decodeJid(alt)].filter(Boolean);
    const botIds = [sock.user?.id, sock.user?.lid].map((id) => id && sock.decodeJid(id));
    const find = (ids: (string | null | undefined)[]) =>
        meta.participants.find((p) => idsOf(p).some((id) => ids.includes(id)));

    const sender = find(senderIds);
    const allowed = isOwner || (entry.need === "view" ? !!sender : !!sender?.admin);
    if (!allowed) {
        await global.dfail("admin", m, sock);
        return null;
    }
    if (entry.need === "manage" && !find(botIds)?.admin) {
        await global.dfail("botAdmin", m, sock);
        return null;
    }
    return meta;
};

const targetsOf = async ({ m, value, meta, sock }: CommunityCtx): Promise<string[]> => {
    const targets = await parseTargets(m, value, meta?.participants, sock);
    if (!targets.length) throw new Error("Provide a number, mention, or reply");
    return targets;
};

const participantAction =
    (action: "add" | "remove" | "promote" | "demote", verb: string) =>
    async (ctx: CommunityCtx): Promise<void> => {
        const { m, sock, community, meta } = ctx;
        let targets = await targetsOf(ctx);
        if (action !== "add") {
            targets = targets
                .map((jid) => findMember(meta.participants, jid)?.id)
                .filter((x): x is string => Boolean(x));
            required(targets.length, "a member of this community");
        }
        const results = await sock.communityParticipantsUpdate(community, targets, action);
        await sendResults(sock, m, verb, results);
        if (action === "add") {
            const sent = await inviteBlocked(sock, community, meta.subject, results, true);
            if (sent) await m.reply(`Privacy settings blocked a direct add. Invites sent: ${sent}`);
        }
    };

const setting =
    (value: "announcement" | "not_announcement" | "locked" | "unlocked", done: string) =>
    async ({
        m,
        sock,
        community,
    }: {
        m: SerializedMessage;
        sock: LioraSocket;
        community: string;
    }): Promise<void> => {
        await sock.communitySettingUpdate(community, value);
        await m.reply(done);
    };

const answerRequests =
    (action: "approve" | "reject", verb: string) =>
    async (ctx: CommunityCtx): Promise<void> => {
        const { m, sock, community, value } = ctx;
        const targets =
            value === "all"
                ? (await sock.communityRequestParticipantsList(community)).map((r) => r.jid)
                : await targetsOf(ctx);
        if (!targets.length) {
            await m.reply("No pending requests");
            return;
        }
        const results = await sock.communityRequestParticipantsUpdate(community, targets, action);
        await sendResults(sock, m, verb, results);
    };

const linkTarget = ({
    m,
    value,
    isOwner,
    isAdmin,
}: {
    m: SerializedMessage;
    value: string;
    isOwner: boolean;
    isAdmin: boolean;
}): string => {
    const target = value.match(GROUP_JID)?.[0] || (m.isGroup ? m.chat : null);
    const jid = required(target, "a group id");
    if (!isOwner && !(jid === m.chat && isAdmin)) {
        throw new Error("You can only move a group you are admin of, from inside it");
    }
    return jid;
};

const commands: SubcommandEntry<CommunityCtx>[] = [
    {
        names: ["info", "i"],
        need: "view",
        run: async ({ m, meta }) => {
            const admins = meta.participants.filter((p) => p.admin).length;
            await m.reply(
                `*${meta.subject}*\nID: ${meta.id}\nMembers: ${meta.participants.length} (${admins} admins)` +
                    (meta.desc ? `\n\n${meta.desc}` : "")
            );
        },
    },
    {
        names: ["groups"],
        need: "view",
        run: async ({ m, sock, community }) => {
            const { linkedGroups } = await sock.communityFetchLinkedGroups(community);
            const lines = linkedGroups.map((g) => `• ${g.subject} (${g.size ?? "?"})\n  ${g.id}`);
            await m.reply(lines.join("\n").slice(0, MAX_LIST_CHARS) || "No linked groups");
        },
    },
    {
        names: ["list"],
        need: "owner",
        run: async ({ m, sock }) => {
            const all = Object.values(await sock.communityFetchAllParticipating());
            const lines = all.map((c) => `• ${c.subject}\n  ${c.id}`);
            await m.reply(lines.join("\n").slice(0, MAX_LIST_CHARS) || "No communities");
        },
    },
    {
        names: ["create"],
        usage: "<name> | <description>",
        need: "owner",
        run: async ({ m, sock, value }) => {
            const [name, description = ""] = value.split("|").map((part) => part.trim());
            const created = await sock.communityCreate(required(name, "a name"), description);
            await m.reply(
                created
                    ? `Community created: ${created.id}`
                    : "WhatsApp's reply could not be read. Check community list before retrying."
            );
        },
    },
    {
        names: ["newgroup"],
        usage: "<name> | <numbers|@>",
        need: "manage",
        run: async ({ m, sock, community, value }) => {
            const [name, numbers = ""] = value.split("|").map((part) => part.trim());
            required(name, "a group name");
            const members = await parseTargets(m, numbers, [], sock);
            const group = await sock.communityCreateGroup(name, members, community);
            await m.reply(
                group
                    ? `Group created: ${group.id}`
                    : "WhatsApp's reply could not be read. Check community groups before retrying."
            );
        },
    },
    {
        names: ["link"],
        usage: "[group id] c=<community id>",
        need: "manage",
        run: async (ctx) => {
            const target = linkTarget(ctx);
            if (target === ctx.community) throw new Error("That is the community itself");
            await ctx.sock.communityLinkGroup(target, ctx.community);
            await ctx.m.reply("Group linked");
        },
    },
    {
        names: ["unlink"],
        usage: "[group id]",
        need: "manage",
        run: async ({ m, sock, community, value }) => {
            const target = value.match(GROUP_JID)?.[0] || (m.isGroup ? m.chat : null);
            await sock.communityUnlinkGroup(required(target, "a group id"), community);
            await m.reply("Group unlinked");
        },
    },
    {
        names: ["add", "a"],
        usage: "<numbers|@|reply>",
        need: "manage",
        run: participantAction("add", "Added"),
    },
    {
        names: ["kick", "k"],
        usage: "<numbers|@|reply>",
        need: "manage",
        run: participantAction("remove", "Removed"),
    },
    {
        names: ["promote", "p"],
        usage: "<numbers|@|reply>",
        need: "manage",
        run: participantAction("promote", "Promoted"),
    },
    {
        names: ["demote", "d"],
        usage: "<numbers|@|reply>",
        need: "manage",
        run: participantAction("demote", "Demoted"),
    },
    {
        names: ["requests"],
        need: "manage",
        run: async ({ m, sock, community }) => {
            const list = await sock.communityRequestParticipantsList(community);
            if (!list.length) {
                await m.reply("No pending requests");
                return;
            }
            await sock.sendMessage(
                m.chat,
                {
                    text: list.map((r, i) => `${i + 1}. @${userOf(r.jid)}`).join("\n"),
                    mentions: list.map((r) => r.jid),
                },
                { quoted: m }
            );
        },
    },
    {
        names: ["approve"],
        usage: "<all|@>",
        need: "manage",
        run: answerRequests("approve", "Approved"),
    },
    {
        names: ["reject"],
        usage: "<all|@>",
        need: "manage",
        run: answerRequests("reject", "Rejected"),
    },
    {
        names: ["subject", "name"],
        usage: "<text>",
        need: "manage",
        run: async ({ m, sock, community, value }) => {
            await sock.communityUpdateSubject(community, required(value, "a new name"));
            await m.reply("Community name updated");
        },
    },
    {
        names: ["desc"],
        usage: "<text | ->",
        need: "manage",
        run: async ({ m, sock, community, value }) => {
            required(value, "a description, or - to remove it");
            await sock.communityUpdateDescription(community, value === "-" ? undefined : value);
            await m.reply("Community description updated");
        },
    },
    {
        names: ["invite", "code"],
        need: "manage",
        run: async ({ m, sock, community }) => {
            const code = await sock.communityInviteCode(community);
            if (!code) throw new Error("WhatsApp returned no invite code");
            await m.reply(`https://chat.whatsapp.com/${code}`);
        },
    },
    {
        names: ["revoke"],
        need: "manage",
        run: async ({ m, sock, community }) => {
            await sock.communityRevokeInvite(community);
            await m.reply("Community link revoked and reset");
        },
    },
    {
        names: ["inviteinfo"],
        usage: "<link>",
        need: "owner",
        run: async ({ m, sock, value }) => {
            const code = required(inviteCodeOf(value || m.quoted?.text), "an invite link");
            const meta = await sock.communityGetInviteInfo(code);
            await m.reply(`*${meta.subject}*\nID: ${meta.id}`);
        },
    },
    {
        names: ["join"],
        usage: "<link>",
        need: "owner",
        run: async ({ m, sock, value }) => {
            const code = required(inviteCodeOf(value || m.quoted?.text), "an invite link");
            const jid = await sock.communityAcceptInvite(code);
            await m.reply(`Joined or requested to join: ${jid}`);
        },
    },
    {
        names: ["accept"],
        usage: "(reply invite card)",
        need: "owner",
        run: async ({ m, sock }) => {
            const invite = m.quoted?.vM?.message?.groupInviteMessage;
            if (!invite) throw new Error("Reply to a community invite message");
            const jid = await sock.communityAcceptInviteV4(m.quoted!.vM.key, invite);
            await m.reply(`Joined: ${jid}`);
        },
    },
    {
        names: ["uninvite"],
        usage: "<numbers|@|reply>",
        need: "manage",
        run: async (ctx) => {
            for (const jid of await targetsOf(ctx)) {
                await ctx.sock.communityRevokeInviteV4(ctx.community, jid);
            }
            await ctx.m.reply("Invite revoked");
        },
    },
    {
        names: ["open", "o"],
        need: "manage",
        run: setting("not_announcement", "All members can send messages"),
    },
    {
        names: ["close", "c"],
        need: "manage",
        run: setting("announcement", "Only admins can send messages"),
    },
    { names: ["lock"], need: "manage", run: setting("locked", "Only admins can edit info") },
    { names: ["unlock"], need: "manage", run: setting("unlocked", "All members can edit info") },
    {
        names: ["addmode"],
        usage: "all|admin",
        need: "manage",
        run: async ({ m, sock, community, value }) => {
            const mode = pick({ all: "all_member_add", admin: "admin_add" } as const, value);
            await sock.communityMemberAddMode(community, mode);
            await m.reply(`Who can add members: ${value}`);
        },
    },
    {
        names: ["approval"],
        usage: "on|off",
        need: "manage",
        run: async ({ m, sock, community, value }) => {
            await sock.communityJoinApprovalMode(
                community,
                pick({ on: "on", off: "off" } as const, value)
            );
            await m.reply(`Join approval ${value}`);
        },
    },
    {
        names: ["ephemeral", "timer"],
        usage: "off|24h|7d|90d",
        need: "manage",
        run: async ({ m, sock, community, value }) => {
            await sock.communityToggleEphemeral(community, pick(TIMERS, value));
            await m.reply(`Disappearing messages: ${value}`);
        },
    },
    {
        names: ["announce"],
        usage: "<text>",
        need: "manage",
        run: async ({ m, sock, community, value }) => {
            required(value, "the announcement text");
            const { linkedGroups } = await sock.communityFetchLinkedGroups(community);
            for (const { id } of linkedGroups) {
                if ((await sock.getGroup(id!))?.isCommunityAnnounce) {
                    await sock.sendMessage(id!, { text: value });
                    await m.reply("Announcement sent");
                    return;
                }
            }
            throw new Error("Announcement group not found");
        },
    },
    {
        names: ["leave"],
        usage: "confirm",
        need: "owner",
        run: async ({ m, sock, community, value }) => {
            if (value !== "confirm") {
                await m.reply("Send leave confirm to leave this community");
                return;
            }
            await m.reply("Leaving this community");
            await sock.communityLeave(community);
        },
    },
];

const router = createRouter("Community Commands", commands);
const STANDALONE = new Set(["list", "create", "inviteinfo", "join", "accept"]);

const handler: PluginHandler = async (m, ctx) => {
    const { args, usedPrefix, command } = ctx;
    const entry = router.find((args[0] || "").toLowerCase());
    if (!entry) {
        await m.reply(router.help(usedPrefix + command));
        return;
    }
    if (entry.need === "owner" && !(await permitted("owner", m, ctx))) return;

    try {
        const raw = restOf(m.text);
        const flag = raw.match(/\bc=([\d-]+@g\.us)/)?.[1];
        const value = raw.replace(/\bc=\S+/, "").trim();
        const run = { ...ctx, m, value, flag } as CommunityCtx;

        if (!STANDALONE.has(entry.names[0])) {
            run.community = resolveCommunity(run);
            if (entry.need !== "owner") {
                const meta = await authorize(entry, run);
                if (!meta) return;
                run.meta = meta;
            }
        }

        await entry.run(run);
    } catch (e) {
        await m.reply(`Error: ${(e as Error).message}`);
    }
};

handler.help = ["community"];
handler.tags = ["group"];
handler.command = /^(community|komunitas|cm)$/i;

export default handler;
