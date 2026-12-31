/**
 * @file Actions on a replied message
 * @module plugins/tool/msg
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { getAggregateVotesInPollMessage } from "baileys";
import { jidOf, pick, required, subcommandPlugin, userOf } from "#lib/subcommand";
import type { SubcommandEntry } from "#lib/subcommand";
import type { LioraSocket, QuotedMessage, SerializedMessage } from "../../types/index.ts";

const PIN_SECONDS = { "24h": 86_400, "7d": 604_800, "30d": 2_592_000 };
const RSVP = { going: "going", maybe: "maybe", no: "notGoing" } as const;

interface AddonRow {
    kind?: string;
    actor: string;
    value?: unknown;
}

const quoted = (m: SerializedMessage): QuotedMessage => required(m.quoted, "a replied message");
const moderator = (m: SerializedMessage): string => (m.isGroup ? "admin" : "owner");
const deleter = (m: SerializedMessage): string =>
    m.quoted?.fromMe ? moderator(m) : m.isGroup ? "manage" : "owner";

const pollOptions = (q: QuotedMessage): string[] =>
    ((q.options as { optionName: string }[] | undefined) || []).map((option) => option.optionName);

const pollResults = (sock: LioraSocket, m: SerializedMessage, q: QuotedMessage) => {
    const stored = required(sock.store.find(m.chat, q.id), "a poll that is still stored");
    const addons = sock.store.state.addonsOf(
        stored.key.remoteJid as string,
        q.id as string
    ) as AddonRow[];
    const pollUpdates = addons
        .filter((addon) => addon.kind === "vote")
        .map((addon) => ({
            pollUpdateMessageKey: {
                remoteJid: m.chat,
                fromMe: addon.actor === "me",
                participant: addon.actor === "me" ? undefined : addon.actor,
            },
            vote: {
                selectedOptions: JSON.parse(addon.value as string).map((v: string) =>
                    Buffer.from(v, "base64")
                ),
            },
        }));

    return getAggregateVotesInPollMessage(
        { message: stored.message, pollUpdates },
        sock.decodeJid(sock.user?.id ?? null) ?? undefined
    );
};

const commands: SubcommandEntry[] = [
    {
        names: ["info"],
        need: "owner",
        run: async ({ m, sock }) => {
            const q = quoted(m);
            const stored = sock.store.find(m.chat, q.id);
            const addons = sock.store.state.addonsOf(
                stored?.key.remoteJid || m.chat,
                q.id as string
            ) as AddonRow[];
            const who = (kind: string) => addons.filter((a) => a.kind === kind).map((a) => a.actor);
            const lines = ["read", "played", "delivered"].map(
                (kind) =>
                    `${kind}: ${
                        who(kind)
                            .map((jid) => `@${userOf(jid)}`)
                            .join(" ") || "-"
                    }`
            );
            const reactions = addons
                .filter((a) => a.kind === "reaction")
                .map((a) => `${a.value} ${a.actor === "me" ? "me" : `@${userOf(a.actor)}`}`);
            const rsvps = who("rsvp").length;
            await sock.sendMessage(
                m.chat,
                {
                    text: [
                        ...lines,
                        `reactions: ${reactions.join(", ") || "-"}`,
                        ...(rsvps ? [`event replies: ${rsvps}`] : []),
                    ].join("\n"),
                    mentions: addons.map((a) => a.actor).filter((a) => a.includes("@")),
                },
                { quoted: m }
            );
        },
    },
    {
        names: ["results"],
        need: "any",
        run: async ({ m, sock }) => {
            const q = quoted(m);
            const results = pollResults(sock, m, q);
            await m.reply(
                results.map((r) => `${r.name}: ${r.voters.length}`).join("\n") || "No votes yet"
            );
        },
    },
    {
        names: ["react"],
        usage: "<emoji | ->",
        need: "any",
        run: async ({ m, value }) => {
            required(value, "an emoji, or - to remove it");
            await quoted(m).react(value === "-" ? "" : value);
        },
    },
    {
        names: ["edit"],
        usage: "<text>",
        need: "owner",
        run: async ({ m, value }) => {
            await quoted(m).edit(required(value, "the new text"));
        },
    },
    {
        names: ["delete", "del"],
        need: deleter,
        run: async ({ m }) => {
            await quoted(m).delete();
        },
    },
    {
        names: ["pin"],
        usage: "[24h|7d|30d]",
        need: moderator,
        run: async ({ m, value }) => {
            await quoted(m).pin(pick(PIN_SECONDS, value || "24h"));
        },
    },
    {
        names: ["unpin"],
        need: moderator,
        run: async ({ m }) => {
            await quoted(m).unpin();
        },
    },
    {
        names: ["keep"],
        need: moderator,
        run: async ({ m }) => {
            await quoted(m).keep(true);
        },
    },
    {
        names: ["unkeep"],
        need: moderator,
        run: async ({ m }) => {
            await quoted(m).keep(false);
        },
    },
    {
        names: ["star"],
        need: "owner",
        run: async ({ m }) => {
            await quoted(m).star(true);
            await m.reply("Starred");
        },
    },
    {
        names: ["unstar"],
        need: "owner",
        run: async ({ m }) => {
            await quoted(m).star(false);
            await m.reply("Unstarred");
        },
    },
    {
        names: ["vote"],
        usage: "<1,2,...>",
        need: "owner",
        run: async ({ m, value }) => {
            const q = quoted(m);
            const options = pollOptions(q);
            const chosen = value
                .split(/[\s,]+/)
                .map((n) => options[Number(n) - 1])
                .filter(Boolean);
            await q.vote(
                required(chosen.length && chosen, "option numbers from the poll") as string[]
            );
        },
    },
    {
        names: ["addoption"],
        usage: "<text>",
        need: "any",
        run: async ({ m, value }) => {
            await quoted(m).addPollOption(required(value, "the option text"));
        },
    },
    {
        names: ["rsvp"],
        usage: "going|maybe|no",
        need: "owner",
        run: async ({ m, value }) => {
            await quoted(m).rsvp(pick(RSVP, value));
        },
    },
    {
        names: ["forward"],
        usage: "<number|jid>",
        need: "owner",
        run: async ({ m, value }) => {
            await quoted(m).forward(required(jidOf(value, ""), "a number or jid"));
            await m.reply("Forwarded");
        },
    },
];

export default subcommandPlugin("Message Actions", commands, {
    help: ["msg"],
    tags: ["tool"],
    command: /^msg$/i,
});
