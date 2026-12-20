/**
 * @file Media tools (convert and resend)
 * @module plugins/tools/to
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { downloadMediaMessage } from "baileys";
import { fileTypeFromBuffer } from "file-type";
import { toGif, toMp3, toMp4, toOpus, toPtv } from "#lib/converter.js";
import { safeFetch } from "#lib/fetch.js";

const MEDIA_TYPES = ["imageMessage", "videoMessage", "audioMessage", "documentMessage", "stickerMessage"];
const TEXT_TYPES = new Set(["conversation", "extendedTextMessage"]);
const OPUS_MIME = "audio/ogg; codecs=opus";
const URL_RE = /https?:\/\/[^\s<>"')]+/i;
const FETCH_OPTIONS = { maxBytes: 100 * 1024 * 1024, timeoutMs: 30_000, deadlineMs: 180_000 };

const sniff = async (buf, hint) => {
    const type = await fileTypeFromBuffer(buf);
    const fallback = hint && hint !== "application/octet-stream" ? hint : "application/octet-stream";
    const mime = type?.mime ?? fallback;
    return { mime, ext: type?.ext ?? "bin", kind: mime.split("/")[0] };
};

const asMp4 = (buf, mime) => (mime === "video/mp4" ? buf : toMp4(buf));

const audioMime = (mime, ext) => {
    if (ext === "opus" || mime === "audio/ogg") return OPUS_MIME;
    if (/^audio\/(x-)?m4a$/.test(mime)) return "audio/mp4";
    return mime;
};

const autoContent = async (buf, { name, hint } = {}) => {
    const { mime, ext, kind } = await sniff(buf, hint);
    if (mime === "image/webp") return { sticker: buf };
    if (mime === "image/gif") return { video: await toGif(buf), gifPlayback: true };
    if (kind === "image") return { image: buf };
    if (kind === "video") return { video: await asMp4(buf, mime) };
    if (kind === "audio") return { audio: buf, mimetype: audioMime(mime, ext) };
    return { document: buf, mimetype: mime, fileName: name || `file.${ext}` };
};

const findMedia = (node, depth = 0) => {
    if (!node || typeof node !== "object" || ArrayBuffer.isView(node) || depth > 5) return null;
    for (const type of MEDIA_TYPES) {
        if (node[type]) return { type, content: node[type] };
    }
    for (const value of Object.values(node)) {
        const hit = findMedia(value, depth + 1);
        if (hit) return hit;
    }
    return null;
};

const hasMedia = (q) => {
    const msg = q.msg || q;
    return Boolean(msg.mimetype || findMedia(msg) || findMedia(q.message));
};

const loadMedia = async (sock, q) => {
    const msg = q.msg || q;

    if (msg.mimetype && typeof q.download === "function") {
        return { buf: await q.download(), name: msg.fileName };
    }

    const hit = findMedia(msg) ?? findMedia(q.message);
    if (!hit) {
        const wrong = q.mtype && !TEXT_TYPES.has(q.mtype);
        throw new Error(wrong ? `Unsupported message (${q.mtype})` : "Reply to a media message");
    }

    const buf = await downloadMediaMessage(
        { key: q.key, message: { [hit.type]: hit.content } },
        "buffer",
        {},
        { reuploadRequest: sock.updateMediaMessage, logger: sock.logger }
    );
    return { buf, name: hit.content.fileName };
};

const source = async (sock, m, allowed) => {
    const { buf, name } = await loadMedia(sock, m.quoted ?? m);
    if (!buf?.length) throw new Error("Download failed");

    const info = await sniff(buf);
    if (allowed && !allowed.includes(info.kind)) {
        throw new Error(`Supported: ${allowed.join(", ")}`);
    }
    return { buf, name, ...info };
};

const actions = {
    async ptt(m, _rest, sock) {
        const { buf } = await source(sock, m, ["audio", "video"]);
        return { audio: await toOpus(buf, { maxSeconds: 0 }), mimetype: OPUS_MIME, ptt: true };
    },

    async mp3(m, _rest, sock) {
        const { buf } = await source(sock, m, ["audio", "video"]);
        return { audio: await toMp3(buf), mimetype: "audio/mpeg" };
    },

    async ptv(m, _rest, sock) {
        const { buf } = await source(sock, m, ["video"]);
        return { video: await toPtv(buf), ptv: true };
    },

    async gif(m, _rest, sock) {
        const { buf, mime, kind } = await source(sock, m, ["video", "image"]);
        if (kind === "image" && mime !== "image/gif") throw new Error("Supported: video, gif");
        return { video: await toGif(buf), gifPlayback: true };
    },

    async viewonce(m, _rest, sock) {
        const { buf, mime, kind } = await source(sock, m, ["image", "video", "audio"]);
        if (kind === "audio") {
            const audio = await toOpus(buf, { maxSeconds: 0 });
            return { audio, mimetype: OPUS_MIME, ptt: true, viewOnce: true };
        }
        if (kind === "video") return { video: await asMp4(buf, mime), viewOnce: true };
        return { image: buf, viewOnce: true };
    },

    async media(m, _rest, sock) {
        const { buf, name } = await source(sock, m);
        return autoContent(buf, { name });
    },

    async get(m, rest, sock) {
        const argUrl = rest.join(" ").match(URL_RE)?.[0];
        const q = m.quoted;

        if (!argUrl && q && hasMedia(q)) {
            const { buf, name } = await source(sock, m);
            return autoContent(buf, { name });
        }

        const url = argUrl ?? q?.text?.match(URL_RE)?.[0];
        if (!url) throw new Error("Reply to a media message or provide a link");

        const { buffer, fileName, contentType } = await safeFetch(url, FETCH_OPTIONS);
        return autoContent(buffer, { name: fileName, hint: contentType.split(";")[0].trim() });
    },
};

const usage = (prefix, command) =>
    `*Media Tools*\n\n` +
    `*Usage:*\n` +
    `│ • ${prefix + command} ptt - Audio/video to voice note\n` +
    `│ • ${prefix + command} mp3 - Audio/video to MP3\n` +
    `│ • ${prefix + command} ptv - Video to video note\n` +
    `│ • ${prefix + command} gif - Video to GIF\n` +
    `│ • ${prefix + command} viewonce - Image/video/audio to view once\n` +
    `│ • ${prefix + command} media - Document to regular media\n` +
    `│ • ${prefix + command} get <link> - Download & resend any media\n\n` +
    `*Note:* Reply to the media (get also works on a reply to a link)`;

let handler = async (m, { sock, args, usedPrefix, command }) => {
    const action = actions[(args[0] || "").toLowerCase()];
    if (!action) return m.reply(usage(usedPrefix, command));

    await global.loading(m, sock);

    try {
        const content = await action(m, args.slice(1), sock);
        await sock.sendMessage(m.chat, content, { quoted: m });
    } catch (e) {
        global.logger.error({ error: e?.message, stack: e?.stack }, "tools failed");
        m.reply(`Error: ${e.message}`);
    } finally {
        await global.loading(m, sock, true);
    }
};

handler.help = ["to", "tool"];
handler.tags = ["tools"];
handler.command = /^(to|tool)$/i;

export default handler;
