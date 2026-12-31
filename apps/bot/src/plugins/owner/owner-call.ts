/**
 * @file Voice, video and group call commands
 * @module plugins/owner/call
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import {
    currentSession,
    getCalls,
    getIncomingPolicy,
    listSessions,
    play,
    setIncomingPolicy,
    startRecording,
    stopRecording,
    track,
} from "#lib/calls";
import type { MediaHit } from "#lib/converter";
import { createRouter, findMember, idsOf, parseTargets, restOf, userOf } from "#lib/subcommand";
import type { SubcommandEntry } from "#lib/subcommand";
import type { GroupParticipant } from "baileys";
import type { Call, CallManager } from "baileys-voip";
import type {
    LioraSocket,
    PluginContext,
    PluginHandler,
    SerializedMessage,
} from "../../types/index.ts";

const MAX_RING = 31;

type CallCtx = PluginContext & { m: SerializedMessage; value: string };
type CallSession = ReturnType<typeof currentSession>;

const required = <T>(value: T | null | undefined, what: string): T => {
    if (!value) throw new Error(`Provide ${what}`);
    return value;
};

const toggle = (value: string, on = "on", off = "off"): boolean => {
    if (value === on) return true;
    if (value === off) return false;
    throw new Error(`Use ${on} or ${off}`);
};

const targetOf = async ({ m, value, participants, sock }: CallCtx): Promise<string> => {
    const [target] = await parseTargets(m, value, participants, sock);
    return required(target, "a number, mention, or reply");
};

const aliasesOf = async (
    sock: LioraSocket,
    jid: string,
    participants: GroupParticipant[]
): Promise<string[]> => {
    const ids = new Set([jid, ...idsOf(findMember(participants, jid))]);
    const mapping = sock.signalRepository?.lidMapping;
    try {
        const other = jid.endsWith("@lid")
            ? await mapping?.getPNForLID(jid)
            : await mapping?.getLIDForPN(jid);
        if (other) ids.add(sock.decodeJid(other) as string);
    } catch (e) {
        global.logger?.debug({ jid, error: (e as Error).message }, "LID lookup failed");
    }
    return [...ids];
};

const groupTargets = async ({
    m,
    sock,
    participants,
    picks,
}: {
    m: SerializedMessage;
    sock: LioraSocket;
    participants: GroupParticipant[];
    picks: string;
}): Promise<{ ids: string[]; large: boolean }> => {
    const own = [sock.user?.id, sock.user?.lid]
        .filter((id): id is string => Boolean(id))
        .map((id) => sock.decodeJid(id));
    const chosen =
        m.mentionedJid?.length || /\d{5,}/.test(picks)
            ? (await parseTargets(m, picks, participants, sock)).map((jid) =>
                  findMember(participants, jid)
              )
            : participants;
    const ids = [
        ...new Set(
            chosen
                .filter(
                    (p): p is GroupParticipant =>
                        Boolean(p) && !idsOf(p).some((id) => own.includes(sock.decodeJid(id)))
                )
                .map((p) => p.id)
        ),
    ];

    if (!ids.length) throw new Error("No other group member to ring");
    if (ids.length > MAX_RING) {
        throw new Error(
            `${ids.length} members, but one call rings at most ${MAX_RING}. ` +
                "Mention who to ring: call group confirm @a @b"
        );
    }
    const others = participants.filter(
        (p) => !idsOf(p).some((id) => own.includes(sock.decodeJid(id)))
    );
    return { ids, large: others.length > MAX_RING };
};

const ringMembers = async (
    manager: CallManager,
    { group, ids, large, video }: { group: string; ids: string[]; large: boolean; video: boolean }
): Promise<{ call: Call; bound: boolean }> => {
    if (!large) {
        try {
            return { call: await manager.placeGroupCall(ids, { group, video }), bound: true };
        } catch (e) {
            if (!/\b412\b/.test((e as Error).message)) throw e;
        }
    }
    const call =
        ids.length === 1
            ? await manager.place(ids[0], { video })
            : await manager.placeGroupCall(ids, { video });
    return { call, bound: false };
};

const explain = (e: Error): Error => {
    if (/authoritative group roster/.test(e.message)) {
        return new Error(
            "This call is not tied to a group, so nobody can be rung twice. Call again"
        );
    }
    if (/not ready for group promotion/.test(e.message)) {
        return new Error("The call is not ready to add people yet, try again in a few seconds");
    }
    return e;
};

const dial =
    (video: boolean) =>
    async (ctx: CallCtx): Promise<void> => {
        const { m, sock } = ctx;
        const target = await targetOf(ctx);
        const service = await getCalls(sock);
        track(service, await service.manager.place(target, { video }), target);
        await m.reply(video ? "Video calling..." : "Calling...");
    };

const control =
    (action: (session: CallSession) => unknown, done: string) =>
    async ({ m }: { m: SerializedMessage }): Promise<void> => {
        await action(currentSession());
        await m.reply(done);
    };

const commands: SubcommandEntry[] = [
    { names: ["voice"], usage: "<number|@|reply>", run: dial(false) },
    { names: ["video"], usage: "<number|@|reply>", run: dial(true) },
    {
        names: ["group"],
        usage: "confirm [video] [@members]",
        run: async ({ m, sock, value }) => {
            if (!m.isGroup) throw new Error("Use this inside the group");
            const words = value.split(/\s+/);
            if (!words.includes("confirm")) {
                await m.reply("This rings members of this group. Send: call group confirm");
                return;
            }
            const video = words.includes("video");
            const { participants } = await sock.groupMetadata(m.chat);
            const picks = value.replace(/\b(confirm|video)\b/g, "").trim();
            const { ids, large } = await groupTargets({ m, sock, participants, picks });
            const service = await getCalls(sock);
            const request = { group: m.chat, ids, large, video };
            const { call, bound } = await ringMembers(service.manager, request);
            track(service, call, m.chat);
            await m.reply(
                bound
                    ? `Ringing ${ids.length} member(s)...`
                    : `Ringing ${ids.length} member(s) in a separate call, WhatsApp did not allow one tied to this group`
            );
        },
    },
    {
        names: ["accept"],
        usage: "[video]",
        run: async ({ m, sock, value }) => {
            const service = await getCalls(sock);
            const offer = [...service.manager.ringing.values()].at(-1);
            if (!offer) throw new Error("Nothing is ringing");
            const call = await offer.accept({ video: value === "video" });
            track(service, call, offer.groupJid || offer.caller);
            await m.reply("Answered");
        },
    },
    {
        names: ["reject"],
        run: async ({ m, sock }) => {
            const service = await getCalls(sock);
            const offer = [...service.manager.ringing.values()].at(-1);
            if (!offer) throw new Error("Nothing is ringing");
            await offer.reject();
            await m.reply("Rejected");
        },
    },
    { names: ["end", "hangup"], run: control((s) => s.call.hangup(), "Call ended") },
    {
        names: ["status"],
        run: async ({ m }) => {
            const lines = listSessions().map(
                ({ call, chat }) =>
                    `• ${call.status} ${call.kind} ${chat ? userOf(chat) : "link"}\n  ${call.id}` +
                    (call.isGroup ? `\n  ${call.participants.length} in the call` : "")
            );
            await m.reply(`Incoming: ${getIncomingPolicy()}\n${lines.join("\n") || "No calls"}`);
        },
    },
    {
        names: ["play"],
        usage: "(reply audio/video)",
        run: async ({ m }) => {
            const q = m.quoted?.media ? m.quoted : m;
            const media = required(q.media, "audio or video") as MediaHit;
            const video = await play(currentSession(), media, (file, max) => q.saveTo(file, max));
            await m.reply(video ? "Playing audio and video" : "Playing audio");
        },
    },
    {
        names: ["pause"],
        run: control((s) => {
            s.audio?.pause();
            s.video?.pause();
        }, "Paused"),
    },
    {
        names: ["resume"],
        run: control((s) => {
            s.audio?.unpause();
            s.video?.unpause();
        }, "Resumed"),
    },
    {
        names: ["stop"],
        run: control((s) => {
            s.audio?.stop();
            s.video?.stop();
        }, "Stopped"),
    },
    { names: ["mute"], run: control((s) => s.call.setMuted(true), "Muted") },
    { names: ["unmute"], run: control((s) => s.call.setMuted(false), "Unmuted") },
    {
        names: ["camera"],
        usage: "on|off",
        run: async ({ m, value }) => {
            const session = currentSession();
            if (!toggle(value)) {
                await session.call.stopVideo();
                session.videoStopped = true;
            } else if (session.call.videoStates?.peer === "upgradeRequest") {
                await session.call.acceptVideo();
            } else if (session.videoStopped) {
                await session.call.resumeVideo();
                session.videoStopped = false;
            } else {
                await session.call.startVideo();
            }
            await m.reply(`Camera ${value}`);
        },
    },
    {
        names: ["record"],
        usage: "[video] | stop",
        run: async ({ m, value }) => {
            const session = currentSession();
            if (value === "stop") {
                const saved = await stopRecording(session);
                await m.reply(saved ? "Recording sent" : "Nothing was recorded");
                return;
            }
            await startRecording(session, m.chat, { video: value === "video" });
            await m.reply("Recording started");
        },
    },
    {
        names: ["ring", "invite"],
        usage: "<number|@|reply>",
        run: async (ctx) => {
            const { m, sock } = ctx;
            const { call } = currentSession();
            const target = await targetOf(ctx);
            const ids = await aliasesOf(sock, target, ctx.participants);
            const entry = call.groupState?.snapshot?.participants?.find((p) =>
                ids.includes(sock.decodeJid(p.jid) as string)
            );

            const direct = !call.isGroup;
            if (direct && call.status !== "active") {
                await m.reply(
                    `The 1:1 call is still ${call.status}. Add people once it connects, or send call end first`
                );
                return;
            }
            if (entry?.state === "connected") {
                await m.reply("Already in the call");
                return;
            }

            try {
                if (entry) await call.ring(entry.jid);
                else await call.invite(target);
            } catch (e) {
                throw explain(e as Error);
            }

            if (entry) {
                await m.reply("Ringing again");
                return;
            }
            await m.reply(direct ? "Invited, this is now a group call" : "Invited to the call");
        },
    },
    {
        names: ["hand"],
        usage: "up|down",
        run: async ({ m, value }) => {
            const raised = toggle(value, "up", "down");
            await currentSession().call.raiseHand(raised);
            await m.reply(raised ? "Hand raised" : "Hand lowered");
        },
    },
    {
        names: ["react"],
        usage: "<emoji | ->",
        run: async ({ m, value }) => {
            required(value, "an emoji, or - to remove it");
            currentSession().call.react(value === "-" ? "" : value);
            await m.reply("Reaction sent");
        },
    },
    {
        names: ["screen"],
        usage: "on|off",
        run: async ({ m, value }) => {
            const { call } = currentSession();
            await (toggle(value) ? call.startScreenShare() : call.stopScreenShare());
            await m.reply(`Screen share ${value}`);
        },
    },
    {
        names: ["link"],
        usage: "[video]",
        run: async ({ m, sock, value }) => {
            const { manager } = await getCalls(sock);
            const link = await manager.createCallLink(value === "video" ? "video" : "audio");
            await m.reply(link.url);
        },
    },
    {
        names: ["preview"],
        usage: "<link>",
        run: async ({ m, sock, value }) => {
            const { manager } = await getCalls(sock);
            const info = await manager.previewCallLink(required(value, "a call link"));
            await m.reply(
                `Creator: ${info.creator}\nWaiting room: ${info.waitingRoomEnabled}\nAdmin: ${info.isAdmin}`
            );
        },
    },
    {
        names: ["join"],
        usage: "<link> [video]",
        run: async ({ m, sock, value }) => {
            const [link, media] = value.split(/\s+/);
            const service = await getCalls(sock);
            const call = await service.manager.joinCallLink(required(link, "a call link"), {
                video: media === "video",
            });
            track(service, call, null);
            await m.reply(call.status === "waiting" ? "Waiting for an admin" : "Joined");
        },
    },
    {
        names: ["admit"],
        usage: "<all|number>",
        run: async (ctx) => {
            const { call } = currentSession();
            const users =
                ctx.value === "all"
                    ? (call.waitingRoom?.users || []).map((u) => u.jid)
                    : [await targetOf(ctx)];
            for (const jid of users) await call.admit(jid);
            await ctx.m.reply(`Admitted: ${users.length}`);
        },
    },
    {
        names: ["deny"],
        usage: "<number>",
        run: async (ctx) => {
            await currentSession().call.deny(await targetOf(ctx));
            await ctx.m.reply("Denied");
        },
    },
    {
        names: ["approval"],
        usage: "on|off",
        run: async ({ m, value }) => {
            await currentSession().call.setApprovalRequired(toggle(value));
            await m.reply(`Waiting room ${value}`);
        },
    },
    {
        names: ["incoming"],
        usage: "ignore|reject|owner|accept",
        run: async ({ m, sock, value }) => {
            setIncomingPolicy(value);
            if (value !== "ignore") await getCalls(sock);
            await m.reply(`Incoming calls: ${value}`);
        },
    },
];

const router = createRouter("Call Commands", commands);

const handler: PluginHandler = async (m, ctx) => {
    const { args, usedPrefix, command } = ctx;
    const entry = router.find((args[0] || "").toLowerCase());
    if (!entry) {
        await m.reply(router.help(usedPrefix + command));
        return;
    }

    try {
        await entry.run({ ...ctx, m, value: restOf(m.text) });
    } catch (e) {
        await m.reply(`Error: ${(e as Error).message}`);
    }
};

handler.help = ["call"];
handler.tags = ["owner"];
handler.command = /^call$/i;
handler.owner = true;

export default handler;
