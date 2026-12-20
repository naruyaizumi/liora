/**
 * @file Sticker command handler
 * @module plugins/maker/sticker
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { sticker, toOpus } from "#lib/converter.js";
import { safeFetch } from "#lib/fetch.js";
import { fileTypeFromBuffer } from "file-type";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024;
const MAX_SECONDS = 30;
const MAX_SOUND_BYTES = 1024 * 1024;
const SOUND_REF_TTL_MS = 12 * 60 * 60 * 1000;
const SOUND_REF_MAX = 300;

const isHttp = (text) => /^https?:\/\/\S+$/i.test(text);

const unwrapSticker = (content) => content?.audioStickerMessage?.message ?? content;

const stickerAudioOf = (content) => unwrapSticker(content)?.stickerMessage?.audioMessage ?? null;

const soundRefs = new Map();

const rememberSound = (id, node) => {
    soundRefs.delete(id);
    soundRefs.set(id, { node, at: Date.now() });
    if (soundRefs.size > SOUND_REF_MAX) soundRefs.delete(soundRefs.keys().next().value);
};

const recallSound = (id) => {
    const entry = id && soundRefs.get(id);
    if (!entry) return null;
    if (Date.now() - entry.at > SOUND_REF_TTL_MS) {
        soundRefs.delete(id);
        return null;
    }
    return entry.node;
};

const isOggOpus = (buf) =>
    buf.length > 0 && buf.length <= MAX_SOUND_BYTES && buf.toString("ascii", 0, 4) === "OggS";

const fetchMedia = async (url) => {
    const { buffer } = await safeFetch(url, { maxBytes: MAX_DOWNLOAD_BYTES });
    const mime = (await fileTypeFromBuffer(buffer))?.mime || "";
    const kind = ["image", "video", "audio"].find((k) => mime.startsWith(`${k}/`));

    if (!kind) throw new Error("URL must point directly to an image, video or audio file");

    return { buffer, kind };
};

const usage = (p) => `*Sticker Maker*

*Sticker:*
• ${p}s (reply or caption an image, GIF or video)
• ${p}s pack|author
• ${p}s <image or video url>

*Sound (max ${MAX_SECONDS}s):*
• A video or sticker keeps its own sound
• Send the audio first, then send an image or video with caption ${p}s while replying to the audio
• Or reply an image or video with ${p}s <audio url>
• Or ${p}s <image url> <audio url>`;

const audioOnly = (p) => `*Audio needs an image or video*

• Reply the audio with an image or video captioned ${p}s
• Or reply an image or video with:
  ${p}s https://example.com/sound.mp3
• Or send both links:
  ${p}s https://example.com/pic.jpg https://example.com/sound.mp3`;

let handler = async (m, { sock, args, usedPrefix }) => {
    const contentOf = (t) => (t === m ? m.message : t.vM?.message);
    const keyOf = (t) => (t === m ? m.key : t.vM?.key);

    const kindOf = (t) => {
        const mime = (t.msg || t)?.mimetype || "";
        if (mime) return mime.split("/")[0];
        if (unwrapSticker(contentOf(t))?.stickerMessage) return "image";
        return (t.mediaType || "").replace(/Message$/, "").replace("sticker", "image");
    };

    const download = async (t) => {
        const content = contentOf(t);
        const media = content?.audioStickerMessage
            ? await sock.downloadMedia({ key: keyOf(t), message: unwrapSticker(content) })
            : await t.download?.();

        if (!media?.length) throw new Error("Download failed");
        return media;
    };

    const urls = args.filter(isHttp).slice(0, 2);
    const rest = args.filter((arg) => !isHttp(arg)).join(" ");

    const own = kindOf(m) ? m : null;
    const quoted = m.quoted && kindOf(m.quoted) ? m.quoted : null;

    if (!own && !quoted && !urls.length) return m.reply(usage(usedPrefix));

    try {
        await global.loading(m, sock);

        let packName = global.config.stickpack;
        let authorName = global.config.stickauth;

        if (rest.includes("|")) {
            const i = rest.indexOf("|");
            packName = rest.slice(0, i).trim();
            authorName = rest.slice(i + 1).trim();
        }

        const fetched = await Promise.all(urls.map(fetchMedia));
        const pick = (...kinds) => fetched.find((f) => kinds.includes(f.kind));
        const isVisual = (t) => t && ["image", "video"].includes(kindOf(t));
        const load = async (t) => ({ buffer: await download(t), kind: kindOf(t), source: t });

        let visual = null;
        if (isVisual(own)) visual = await load(own);
        else if (pick("image", "video")) visual = { ...pick("image", "video"), source: null };
        else if (isVisual(quoted)) visual = await load(quoted);

        let audio = pick("audio")?.buffer ?? null;
        if (!audio) {
            const holder = [quoted, own].find((t) => t && kindOf(t) === "audio");
            if (holder) audio = await download(holder);
        }

        if (!visual) return await m.reply(audio ? audioOnly(usedPrefix) : usage(usedPrefix));

        const stc = await sticker(visual.buffer, {
            packName,
            authorName,
            emojis: [],
            maxDuration: MAX_SECONDS,
        });

        let sound = null;

        if (!m.isChannel) {
            if (audio) {
                sound = await toOpus(audio, { maxSeconds: MAX_SECONDS });
            } else if (visual.source) {
                const node =
                    stickerAudioOf(contentOf(visual.source)) ?? recallSound(visual.source.id);
                const own = node
                    ? await sock.downloadMedia({
                          key: keyOf(visual.source),
                          message: { audioMessage: node },
                      })
                    : null;

                if (own?.length) {
                    sound = isOggOpus(own) ? own : await toOpus(own, { maxSeconds: MAX_SECONDS });
                }
            }

            if (!sound && visual.kind === "video") {
                sound = await toOpus(visual.buffer, { maxSeconds: MAX_SECONDS, optional: true });
            }
        }

        if (!sound) return await sock.sendMessage(m.chat, { sticker: stc }, { quoted: m });

        const dir = await mkdtemp(join(tmpdir(), "liora-sound-"));

        try {
            const file = join(dir, "sound.ogg");
            await writeFile(file, sound);
            await sock.sendMessage(
                m.chat,
                { sticker: stc, sound: { url: file } },
                { quoted: m }
            );
        } finally {
            await rm(dir, { recursive: true, force: true });
        }
    } catch (e) {
        global.logger.error({ error: e?.message, stack: e?.stack }, "Sticker failed");
        await m.reply(`Error: ${e.message}`);
    } finally {
        await global.loading(m, sock, true);
    }
};

handler.all = async (m) => {
    const node = stickerAudioOf(m.message);
    if (node && m.id) rememberSound(m.id, node);
};

handler.help = ["sticker"];
handler.tags = ["maker"];
handler.command = /^(s(tic?ker)?)$/i;

export default handler;
