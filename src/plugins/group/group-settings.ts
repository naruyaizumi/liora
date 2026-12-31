/**
 * @file Group management command handler
 * @module plugins/group/group
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { selectGroupHistoryMessages } from "baileys";
import type { GroupMetadata, GroupParticipant } from "baileys";
import { runJob } from "#lib/converter";
import type { MediaHit } from "#lib/converter";
import {
    createRouter,
    findMember,
    inviteBlocked,
    inviteCodeOf,
    parseTargets,
    permitted,
    restOf,
    sendResults,
    userOf,
} from "#lib/subcommand";
import type { SubcommandEntry } from "#lib/subcommand";
import { join } from "node:path";
import type {
    LioraSocket,
    PluginContext,
    PluginHandler,
    SerializedMessage,
} from "../../types/index.ts";

const MAX_PICTURE_BYTES = 10 * 1024 * 1024;
const MAX_LIST_CHARS = 4000;
const TIMERS = { off: 0, "24h": 86_400, "7d": 604_800, "90d": 7_776_000 };

type GroupCtx = PluginContext & { m: SerializedMessage; value: string };

const toggle = (value: string): boolean => {
    if (value === "on") return true;
    if (value === "off") return false;
    throw new Error("Use on or off");
};

const pick = <T>(map: Record<string, T>, value: string): T => {
    if (!Object.hasOwn(map, value)) throw new Error(`Use ${Object.keys(map).join(" / ")}`);
    return map[value];
};

const required = <T>(value: T | null | undefined, what: string): T => {
    if (!value) throw new Error(`Provide ${what}`);
    return value;
};

const supported = (sock: LioraSocket, method: string): ((...args: unknown[]) => unknown) => {
    const fn = (sock as unknown as Record<string, unknown>)[method];
    if (typeof fn !== "function") {
        throw new Error("This needs Baileys 7.3.0 or newer");
    }
    return fn as (...args: unknown[]) => unknown;
};

const targetsOf = async ({ m, value, participants, sock }: GroupCtx): Promise<string[]> => {
    const targets = await parseTargets(m, value, participants, sock);
    if (!targets.length) throw new Error("Provide a number, mention, or reply");
    return targets;
};

const membersOf = async (ctx: GroupCtx): Promise<string[]> => {
    const own = [ctx.sock.user?.id, ctx.sock.user?.lid].map((id) => id && ctx.sock.decodeJid(id));
    const members = (await targetsOf(ctx))
        .map((jid) => findMember(ctx.participants, jid))
        .filter((p): p is GroupParticipant => !!p && !own.includes(p.id) && !own.includes(p.lid));
    if (!members.length) throw new Error("Provide a member of this group");
    return members.map((p) => p.id);
};

const participantAction =
    (action: "remove" | "promote" | "demote", verb: string) =>
    async (ctx: GroupCtx): Promise<void> => {
        const { m, sock } = ctx;
        const results = await sock.groupParticipantsUpdate(m.chat, await membersOf(ctx), action);
        await sendResults(sock, m, verb, results);
    };

const setting =
    (value: "announcement" | "not_announcement" | "locked" | "unlocked", done: string) =>
    async ({ m, sock }: { m: SerializedMessage; sock: LioraSocket }): Promise<void> => {
        await sock.groupSettingUpdate(m.chat, value);
        await m.reply(done);
    };

const answerRequests =
    (action: "approve" | "reject", verb: string) =>
    async (ctx: GroupCtx): Promise<void> => {
        const { m, sock, value } = ctx;
        const targets =
            value === "all"
                ? (await sock.groupRequestParticipantsList(m.chat)).map((r) => r.jid)
                : await targetsOf(ctx);
        if (!targets.length) {
            await m.reply("No pending requests");
            return;
        }
        const results = await sock.groupRequestParticipantsUpdate(m.chat, targets, action);
        await sendResults(sock, m, verb, results);
    };

const describe = (meta: GroupMetadata): string => {
    const admins = meta.participants.filter((p) => p.admin).length;
    const yesNo = (flag: unknown): string => (flag ? "yes" : "no");
    return [
        `*${meta.subject}*`,
        `ID: ${meta.id}`,
        meta.owner && `Creator: @${userOf(meta.owner)}`,
        `Members: ${meta.participants.length} (${admins} admins)`,
        `Admins only chat: ${yesNo(meta.announce)}`,
        `Admins only settings: ${yesNo(meta.restrict)}`,
        `Who adds members: ${meta.memberAddMode ? "all" : "admins"}`,
        `Join approval: ${yesNo(meta.joinApprovalMode)}`,
        `Disappearing: ${meta.ephemeralDuration || 0}s`,
        meta.memberShareGroupHistoryMode && `History sharing: ${meta.memberShareGroupHistoryMode}`,
        meta.allowAdminReports !== undefined && `Reports: ${yesNo(meta.allowAdminReports)}`,
        meta.isCommunity && "Type: community",
        meta.linkedParent && `Community: ${meta.linkedParent}`,
        meta.suspended && "SUSPENDED by WhatsApp",
        meta.desc && `\n${meta.desc}`,
    ]
        .filter(Boolean)
        .join("\n");
};

const commands: SubcommandEntry[] = [
    {
        names: ["open", "o"],
        need: "manage",
        run: setting("not_announcement", "Group opened - all members can send messages"),
    },
    {
        names: ["close", "c"],
        need: "manage",
        run: setting("announcement", "Group closed - only admins can send messages"),
    },
    {
        names: ["lock"],
        need: "manage",
        run: setting("locked", "Only admins can edit group info"),
    },
    {
        names: ["unlock"],
        need: "manage",
        run: setting("unlocked", "All members can edit group info"),
    },
    {
        names: ["add", "a"],
        usage: "<numbers|@|reply>",
        need: "manage",
        run: async (ctx) => {
            const { m, sock, groupMetadata } = ctx;
            const targets = await targetsOf(ctx);
            const results = await sock.groupParticipantsUpdate(m.chat, targets, "add");
            await sendResults(sock, m, "Added", results);
            const sent = await inviteBlocked(
                sock,
                m.chat,
                groupMetadata.subject as string,
                results
            );
            if (sent) await m.reply(`Privacy settings blocked a direct add. Invites sent: ${sent}`);
        },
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
        names: ["link", "l"],
        need: "manage",
        run: async ({ m, sock, groupMetadata }) => {
            const code = await sock.groupInviteCode(m.chat);
            await sock.sendMessage(m.chat, {
                interactive: {
                    header: { title: "Group Link" },
                    body: `Group: ${groupMetadata.subject}\nID: ${m.chat}`,
                    footer: "Click button to copy",
                    nativeFlow: {
                        buttons: [
                            {
                                type: "cta_copy",
                                text: "Copy",
                                code: `https://chat.whatsapp.com/${code}`,
                            },
                        ],
                    },
                },
            });
        },
    },
    {
        names: ["revoke", "r"],
        need: "manage",
        run: async ({ m, sock }) => {
            await sock.groupRevokeInvite(m.chat);
            await m.reply("Group link revoked and reset");
        },
    },
    {
        names: ["dl"],
        usage: "[on|off]",
        need: "manage",
        run: async ({ m, sock, value }) => {
            const enabled = sock.store.state.getSetting(m.chat, "dl") === "on";
            const next = value ? toggle(value) : !enabled;
            sock.store.state.setSetting(m.chat, "dl", next ? "on" : null);
            await m.reply(
                next
                    ? "Auto delete is on. Messages from members are deleted, admins and owners are exempt"
                    : "Auto delete is off"
            );
        },
    },
    {
        names: ["info", "i"],
        need: "admin",
        run: async ({ m, sock }) => {
            const meta = await sock.groupMetadata(m.chat);
            await sock.sendMessage(
                m.chat,
                { text: describe(meta), mentions: meta.owner ? [meta.owner] : [] },
                { quoted: m }
            );
        },
    },
    {
        names: ["subject", "name"],
        usage: "<text>",
        need: "manage",
        run: async ({ m, sock, value }) => {
            await sock.groupUpdateSubject(m.chat, required(value, "a new name"));
            await m.reply("Group name updated");
        },
    },
    {
        names: ["desc"],
        usage: "<text | ->",
        need: "manage",
        run: async ({ m, sock, value }) => {
            required(value, "a description, or - to remove it");
            await sock.groupUpdateDescription(m.chat, value === "-" ? undefined : value);
            await m.reply("Group description updated");
        },
    },
    {
        names: ["pp"],
        need: "member",
        run: async ({ m, sock }) => {
            const url = await sock.profilePictureUrl(m.chat, "image").catch(() => null);
            if (!url) {
                await m.reply("No group picture");
                return;
            }
            await sock.sendMessage(m.chat, { image: { url } }, { quoted: m });
        },
    },
    {
        names: ["setpp"],
        usage: "(reply image)",
        need: "manage",
        run: async ({ m, sock }) => {
            const q = m.quoted?.media ? m.quoted : m;
            const media = q.media as MediaHit | null | undefined;
            if (media?.type !== "imageMessage") throw new Error("Reply to an image");
            await runJob(async (dir) => {
                const file = await q.saveTo(join(dir, "picture"), MAX_PICTURE_BYTES);
                await sock.updateProfilePicture(m.chat, { url: file });
            });
            await m.reply("Group picture updated");
        },
    },
    {
        names: ["delpp"],
        need: "manage",
        run: async ({ m, sock }) => {
            await sock.removeProfilePicture(m.chat);
            await m.reply("Group picture removed");
        },
    },
    {
        names: ["addmode"],
        usage: "all|admin",
        need: "manage",
        run: async ({ m, sock, value }) => {
            const mode = pick({ all: "all_member_add", admin: "admin_add" } as const, value);
            await sock.groupMemberAddMode(m.chat, mode);
            await m.reply(`Who can add members: ${value}`);
        },
    },
    {
        names: ["approval"],
        usage: "on|off",
        need: "manage",
        run: async ({ m, sock, value }) => {
            toggle(value);
            await sock.groupJoinApprovalMode(m.chat, value as "on" | "off");
            await m.reply(`Join approval ${value}`);
        },
    },
    {
        names: ["requests"],
        need: "manage",
        run: async ({ m, sock }) => {
            const list = await sock.groupRequestParticipantsList(m.chat);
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
        names: ["ephemeral", "timer"],
        usage: "off|24h|7d|90d",
        need: "manage",
        run: async ({ m, sock, value }) => {
            await sock.groupToggleEphemeral(m.chat, pick(TIMERS, value));
            await m.reply(`Disappearing messages: ${value}`);
        },
    },
    {
        names: ["history"],
        usage: "who all|admin | auto on|off | send @ [limit=n days=n quiet] | import",
        need: "manage",
        run: async (ctx) => {
            const { m, sock, value } = ctx;
            const [action = "", ...rest] = value.split(/\s+/);
            const arg = rest.join(" ");

            if (action === "who") {
                const mode = pick({ all: "all_member_share", admin: "admin_share" } as const, arg);
                await sock.groupMemberShareHistoryMode(m.chat, mode);
                await m.reply(`Who can share history: ${arg}`);
                return;
            }

            if (action === "auto") {
                await sock.chatModify({ groupHistoryToggle: toggle(arg) }, m.chat);
                await m.reply(`Share history with new members: ${arg}`);
                return;
            }

            if (action === "send") {
                const flags = Object.fromEntries(
                    [...arg.matchAll(/\b(limit|days)=(\d+)/g)].map(([, k, v]): [string, number] => [
                        k,
                        Number(v),
                    ])
                );
                const options = {
                    ...(flags.limit ? { limit: flags.limit } : {}),
                    ...(flags.days ? { timeLimitSeconds: flags.days * 86_400 } : {}),
                };
                const who = arg.replace(/\b(limit|days)=\d+|\bquiet\b/g, "").trim();
                const receivers = await membersOf({ ...ctx, value: who });
                const stored = sock.storedMessages(m.chat, 500);
                const messages = selectGroupHistoryMessages(m.chat, stored, options);
                if (!messages.length) {
                    await m.reply("No shareable messages stored yet");
                    return;
                }
                const result = await sock.sendGroupHistory(m.chat, receivers, messages, {
                    ...options,
                    ...(/\bquiet\b/.test(arg) ? { sendNotice: false } : {}),
                });
                const note = result.noticeError ? " (group notice failed)" : "";
                await m.reply(`Sent ${messages.length} messages of history${note}`);
                return;
            }

            if (action === "import") {
                const bundle = sock
                    .storedMessages(m.chat, 500)
                    .find((x) => x.message?.messageHistoryBundle && !x.key.fromMe);
                if (!bundle) throw new Error("No history bundle received in this group");
                const imported = await sock.importGroupHistoryBundle(bundle);
                await m.reply(`Imported ${imported.length} messages`);
                return;
            }

            throw new Error("Use who, auto, send, or import");
        },
    },
    {
        names: ["reports"],
        usage: "on|off",
        need: "manage",
        run: async ({ m, sock, value }) => {
            await supported(sock, "groupAllowAdminReports")(m.chat, toggle(value));
            await m.reply(`Reports to admins ${value}`);
        },
    },
    {
        names: ["report"],
        usage: "(reply message)",
        need: "member",
        run: async ({ m, sock }) => {
            const report = supported(sock, "groupReportMessageToAdmins");
            await report(m.chat, required(m.quoted?.id, "a replied message"));
            await m.reply("Reported to group admins");
        },
    },
    {
        names: ["reportlist"],
        need: "manage",
        run: async ({ m, sock }) => {
            const reports = (await supported(sock, "groupFetchAdminReports")(m.chat)) as {
                messageId: string;
                reporters: { jid: string }[];
            }[];
            if (!reports.length) {
                await m.reply("No reports");
                return;
            }
            const lines = reports.map(
                (r) => `${r.messageId}: ${r.reporters.map((x) => `@${userOf(x.jid)}`).join(" ")}`
            );
            await sock.sendMessage(
                m.chat,
                {
                    text: lines.join("\n").slice(0, MAX_LIST_CHARS),
                    mentions: reports.flatMap((r) => r.reporters.map((x) => x.jid)),
                },
                { quoted: m }
            );
        },
    },
    {
        names: ["tag"],
        usage: "<text | ->",
        need: "admin",
        run: async ({ m, sock, value }) => {
            required(value, "a tag, or - to remove it");
            await sock.updateMemberLabel(m.chat, value === "-" ? "" : value);
            await m.reply("Bot member tag updated");
        },
    },
    {
        names: ["uninvite"],
        usage: "<numbers|@|reply>",
        need: "manage",
        run: async (ctx) => {
            const { m, sock } = ctx;
            for (const jid of await targetsOf(ctx)) await sock.groupRevokeInviteV4(m.chat, jid);
            await m.reply("Invite revoked");
        },
    },
    {
        names: ["inviteinfo"],
        usage: "<link>",
        need: "owner",
        run: async ({ m, sock, value }) => {
            const code = required(inviteCodeOf(value || m.quoted?.text), "an invite link");
            const meta = await sock.groupGetInviteInfo(code);
            await m.reply(`*${meta.subject}*\nID: ${meta.id}\nMembers: ${meta.size}`);
        },
    },
    {
        names: ["join"],
        usage: "<link>",
        need: "owner",
        run: async ({ m, sock, value }) => {
            const code = required(inviteCodeOf(value || m.quoted?.text), "an invite link");
            const jid = await sock.groupAcceptInvite(code);
            await m.reply(`Joined or requested to join: ${jid}`);
        },
    },
    {
        names: ["accept"],
        usage: "(reply invite card)",
        need: "owner",
        run: async ({ m, sock }) => {
            const invite = m.quoted?.vM?.message?.groupInviteMessage;
            if (!invite) throw new Error("Reply to a group invite message");
            const jid = await sock.groupAcceptInviteV4(m.quoted!.vM.key, invite);
            await m.reply(`Joined: ${jid}`);
        },
    },
    {
        names: ["create"],
        usage: "<name> | <numbers|@> | [all|admin history]",
        need: "owner",
        run: async ({ m, sock, value }) => {
            const [name, numbers = "", history] = value.split("|").map((part) => part.trim());
            required(name && !name.startsWith("@") && name, "a group name");
            const members = await parseTargets(m, numbers, [], sock);
            const options = history
                ? {
                      memberShareGroupHistoryMode: pick(
                          { all: "all_member_share", admin: "admin_share" } as const,
                          history
                      ),
                  }
                : undefined;
            const group = await sock.groupCreate(name, members, options);
            await m.reply(`Created ${name}\nID: ${group.id}`);
        },
    },
    {
        names: ["leave"],
        usage: "confirm",
        need: "owner",
        run: async ({ m, sock, value }) => {
            if (!m.isGroup) throw new Error("Use this inside the group");
            if (value !== "confirm") {
                await m.reply("Send leave confirm to leave this group");
                return;
            }
            await m.reply("Leaving this group");
            await sock.groupLeave(m.chat);
        },
    },
    {
        names: ["list"],
        need: "owner",
        run: async ({ m, sock }) => {
            const groups = Object.values(await sock.groupFetchAllParticipating());
            const lines = groups.map((g) => `• ${g.subject}\n  ${g.id}`);
            await m.reply(lines.join("\n").slice(0, MAX_LIST_CHARS) || "No groups");
        },
    },
];

const router = createRouter("Group Commands", commands);

const handler: PluginHandler = async (m, ctx) => {
    const { args, usedPrefix, command } = ctx;
    const entry = router.find((args[0] || "").toLowerCase());
    if (!entry) {
        await m.reply(router.help(usedPrefix + command));
        return;
    }
    if (!(await permitted(entry.need ?? "", m, ctx))) return;

    try {
        await entry.run({ ...ctx, m, value: restOf(m.text) });
    } catch (e) {
        await m.reply(`Error: ${(e as Error).message}`);
    }
};

handler.help = ["group"];
handler.tags = ["group"];
handler.command = /^(g|group)$/i;

export default handler;
