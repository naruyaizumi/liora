/**
 * @file Polls, events, contacts, locations, scheduled and status messages
 * @module plugins/tool/send
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { runJob } from "#lib/converter.js";
import { required, subcommandPlugin } from "#lib/subcommand.js";
import { join } from "node:path";

const MAX_BYTES = 100 * 1024 * 1024;
const UNITS = { m: 60_000, h: 3_600_000, d: 86_400_000 };

const parts = (value) => value.split("|").map((part) => part.trim());

const withContent = async (m, value, send) => {
    const q = m.quoted?.media ? m.quoted : m;
    if (!q.media) return send({ text: required(value, "text or a replied image/video/audio") });

    const { type, content } = q.media;
    await runJob(async (dir) => {
        const url = await q.saveTo(join(dir, "media"), MAX_BYTES);
        const caption = value || undefined;
        if (type === "imageMessage") return send({ image: { url }, caption });
        if (type === "videoMessage") return send({ video: { url }, caption });
        if (type === "audioMessage") {
            return send({ audio: { url }, mimetype: content.mimetype, ptt: true });
        }
        throw new Error("Only text, image, video or audio");
    });
};

const commands = [
    {
        names: ["poll"],
        usage: "<question> | <a> | <b> [| multi]",
        need: "any",
        run: async ({ m, sock, value }) => {
            const [name, ...rest] = parts(value);
            const multi = rest.at(-1) === "multi";
            const values = (multi ? rest.slice(0, -1) : rest).filter(Boolean);
            if (!name || values.length < 2) throw new Error("Give a question and two options");
            await sock.sendPoll(m.chat, name, values, { count: multi ? values.length : 1 });
        },
    },
    {
        names: ["event"],
        usage: "<name> | <YYYY-MM-DD HH:mm> [| description]",
        need: (m) => (m.isGroup ? "admin" : "any"),
        run: async ({ m, sock, value }) => {
            const [name, when = "", description] = parts(value);
            const startDate = new Date(when.replace(" ", "T"));
            if (!name || Number.isNaN(startDate.getTime())) {
                throw new Error("Give a name and a date like 2026-12-31 19:00");
            }
            await sock.sendEvent(m.chat, { name, startDate, description });
        },
    },
    {
        names: ["contact"],
        usage: "<number> | <name> [| business]",
        need: "any",
        run: async ({ m, sock, value }) => {
            const [number = "", name, org] = parts(value);
            if (number.replace(/[^0-9]/g, "").length < 7 || !name) {
                throw new Error("Give a number with country code and a name");
            }
            await sock.sendContacts(m.chat, [{ number, name, org }], { quoted: m });
        },
    },
    {
        names: ["location"],
        usage: "<lat,lng> [| name]",
        need: "any",
        run: async ({ m, sock, value }) => {
            const [coords = "", name] = parts(value);
            const [lat, lng] = coords.split(",").map(Number);
            if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) {
                throw new Error("Give coordinates like -6.2,106.8");
            }
            await sock.sendLocation(m.chat, lat, lng, { name, quoted: m });
        },
    },
    {
        names: ["schedule"],
        usage: "<10m|2h|1d> <text>",
        need: "owner",
        run: async ({ m, sock, value }) => {
            const [, amount, unit, text] = value.match(/^(\d+)([mhd])\s+([\s\S]+)$/) || [];
            required(text, "a delay and a text, like 10m Hello");
            const at = new Date(Date.now() + Number(amount) * UNITS[unit]);
            await sock.sendMessage(m.chat, { text }, { scheduledTimestamp: at });
            await m.reply(`Scheduled for ${at.toISOString()}`);
        },
    },
    {
        names: ["status"],
        usage: "<text> (or reply media)",
        need: "owner",
        run: async ({ m, sock, value }) => {
            await withContent(m, value, (content) => sock.sendStatus(content));
            await m.reply("Status posted");
        },
    },
    {
        names: ["gstatus"],
        usage: "<text> (or reply media)",
        need: "admin",
        run: async ({ m, sock, value }) => {
            await withContent(m, value, (content) => sock.sendGroupStatus(m.chat, content));
            await m.reply("Group status posted");
        },
    },
];

export default subcommandPlugin("Send", commands, {
    help: ["send"],
    tags: ["tool"],
    command: /^send$/i,
});
