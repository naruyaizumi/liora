/**
 * @file Sticker command handler
 * @module plugins/maker/sticker
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { sticker, toOpus } from "#lib/sticker.js";
import { safeFetch } from "#lib/fetch.js";
import { fileTypeFromBuffer } from "file-type";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024;
const VIDEO_SOUND_SECONDS = 10;
const URL_SOUND_SECONDS = 30;

const isHttp = (text) => /^https?:\/\/\S+$/i.test(text);

const kindOf = (q) => {
    const mime = (q?.msg || q)?.mimetype || "";
    if (mime) return mime.split("/")[0];
    return (q?.mediaType || "").replace(/Message$/, "").replace("sticker", "image");
};

const fetchMedia = async (url) => {
    const { buffer } = await safeFetch(url, { maxBytes: MAX_DOWNLOAD_BYTES });
    const mime = (await fileTypeFromBuffer(buffer))?.mime || "";
    const kind = ["image", "video", "audio"].find((k) => mime.startsWith(`${k}/`));

    if (!kind) throw new Error("URL must point directly to an image, video or audio file");

    return { buffer, kind };
};

const downloadMedia = async (target) => {
    const media = await target.download?.();
    if (!media?.length) throw new Error("Download failed");
    return media;
};

const usage = (p) => `*Sticker Maker*

*Sticker:*
• ${p}s (reply or caption an image, GIF or video)
• ${p}s pack|author
• ${p}s <image or video url>

*Sound:*
• A video keeps its own sound automatically
• ${p}s <audio url> (reply or caption an image or video)
• ${p}s <image url> <audio url>

*Note:* Sticker up to 10s, sound up to 30s`;

const audioOnly = (p) => `*Audio needs an image or video*

• Reply or caption an image or video with:
  ${p}s https://example.com/sound.mp3
• Or send both links:
  ${p}s https://example.com/pic.jpg https://example.com/sound.mp3`;

let handler = async (m, { sock, args, usedPrefix }) => {
    const urls = args.filter(isHttp).slice(0, 2);
    const rest = args.filter((arg) => !isHttp(arg)).join(" ");

    const q = [m.quoted, m].find((x) => x && kindOf(x)) ?? m;
    const kind = kindOf(q);

    if (!kind && !urls.length) return m.reply(usage(usedPrefix));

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

        let visual = pick("image", "video");
        if (!visual && (kind === "image" || kind === "video")) {
            visual = { buffer: await downloadMedia(q), kind };
        }

        let audio = pick("audio")?.buffer;
        if (!audio && kind === "audio") audio = await downloadMedia(q);

        if (!visual) return await m.reply(audio ? audioOnly(usedPrefix) : usage(usedPrefix));

        const stc = await sticker(visual.buffer, { packName, authorName, emojis: [] });

        let sound = null;

        if (!m.isChannel) {
            if (audio) {
                sound = await toOpus(audio, { maxSeconds: URL_SOUND_SECONDS });
            } else if (visual.kind === "video") {
                sound = await toOpus(visual.buffer, {
                    maxSeconds: VIDEO_SOUND_SECONDS,
                    optional: true,
                });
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

handler.help = ["sticker"];
handler.tags = ["maker"];
handler.command = /^(s(tic?ker)?)$/i;

export default handler;
