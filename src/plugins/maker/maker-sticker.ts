/**
 * @file Sticker command handler
 * @module plugins/maker/sticker
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { runJob, sniff, sticker, toOpus } from "#lib/converter";
import type { MediaInput } from "#lib/converter";
import { safeFetch } from "#lib/fetch";
import { open } from "node:fs/promises";
import { join } from "node:path";
import { proto } from "baileys";
import type { WAMessage } from "baileys";
import type { PluginHandler, QuotedMessage, SerializedMessage } from "../../types/index.ts";

const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024;
const MAX_SECONDS = 30;
const MAX_SOUND_BYTES = 1024 * 1024;
const SOUND_REF_TTL_MS = 12 * 60 * 60 * 1000;
const SOUND_REF_MAX = 300;

type ToOpusOptions = Parameters<typeof toOpus>[1];

const isHttp = (text: string): boolean => /^https?:\/\/\S+$/i.test(text);

const unwrapSticker = (
    content: proto.IMessage | null | undefined
): proto.IMessage | null | undefined => content?.audioStickerMessage?.message ?? content;

const stickerAudioOf = (
    content: proto.IMessage | null | undefined
): proto.Message.IAudioMessage | null =>
    unwrapSticker(content)?.stickerMessage?.audioMessage ?? null;

const soundRefs = new Map<string, { node: proto.Message.IAudioMessage; at: number }>();

const rememberSound = (id: string, node: proto.Message.IAudioMessage): void => {
    soundRefs.delete(id);
    soundRefs.set(id, { node, at: Date.now() });
    if (soundRefs.size > SOUND_REF_MAX) soundRefs.delete(soundRefs.keys().next().value!);
};

const recallSound = (id: string | null | undefined): proto.Message.IAudioMessage | null => {
    if (!id) return null;
    const entry = soundRefs.get(id);
    if (!entry) return null;
    if (Date.now() - entry.at > SOUND_REF_TTL_MS) {
        soundRefs.delete(id);
        return null;
    }
    return entry.node;
};

const isOggOpus = async (file: string): Promise<boolean> => {
    const handle = await open(file);
    try {
        const { size } = await handle.stat();
        if (!size || size > MAX_SOUND_BYTES) return false;
        const head = Buffer.alloc(4);
        await handle.read(head, 0, 4, 0);
        return head.toString("ascii") === "OggS";
    } finally {
        await handle.close();
    }
};

const fetchMedia = async (url: string, file: string): Promise<{ file: string; kind: string }> => {
    await safeFetch(url, { file, maxBytes: MAX_DOWNLOAD_BYTES, deadlineMs: 180_000 });

    const mime = (await sniff(file))?.mime || "";
    const kind = ["image", "video", "audio"].find((k) => mime.startsWith(`${k}/`));

    if (!kind) throw new Error("URL must point directly to an image, video or audio file");

    return { file, kind };
};

const usage = (p: string): string => `*Sticker Maker*

*Sticker:*
• ${p}s (reply or caption an image, GIF or video)
• ${p}s pack|author
• ${p}s <image or video url>

*Sound (max ${MAX_SECONDS}s):*
• A video or sticker keeps its own sound
• Send the audio first, then send an image or video with caption ${p}s while replying to the audio
• Or reply an image or video with ${p}s <audio url>
• Or ${p}s <image url> <audio url>`;

const audioOnly = (p: string): string => `*Audio needs an image or video*

• Reply the audio with an image or video captioned ${p}s
• Or reply an image or video with:
  ${p}s https://example.com/sound.mp3
• Or send both links:
  ${p}s https://example.com/pic.jpg https://example.com/sound.mp3`;

type MessageRef = SerializedMessage | QuotedMessage;

const handler: PluginHandler = async (m, { sock, args, usedPrefix }) => {
    const contentOf = (t: MessageRef): proto.IMessage | null | undefined =>
        t === m ? m.message : (t as QuotedMessage).vM?.message;
    const keyOf = (t: MessageRef) => (t === m ? m.key : (t as QuotedMessage).vM?.key);

    const kindOf = (t: MessageRef): string => {
        const mime = ((t.msg || t) as { mimetype?: string }).mimetype || "";
        if (mime) return mime.split("/")[0];
        if (unwrapSticker(contentOf(t))?.stickerMessage) return "image";
        return (t.mediaType || "").replace(/Message$/, "").replace("sticker", "image");
    };

    const download = (t: MessageRef, file: string): Promise<string> =>
        t.saveTo(file, MAX_DOWNLOAD_BYTES);

    const urls = args.filter(isHttp).slice(0, 2);
    const rest = args.filter((arg) => !isHttp(arg)).join(" ");

    const own = kindOf(m) ? m : null;
    const quoted = m.quoted && kindOf(m.quoted) ? m.quoted : null;

    if (!own && !quoted && !urls.length) {
        await m.reply(usage(usedPrefix));
        return;
    }

    try {
        await global.loading(m, sock);

        let packName = global.config.stickpack;
        let authorName = global.config.stickauth;

        if (rest.includes("|")) {
            const i = rest.indexOf("|");
            packName = rest.slice(0, i).trim();
            authorName = rest.slice(i + 1).trim();
        }

        await runJob(async (dir) => {
            const fetched: { file: string; kind: string }[] = [];
            for (const [i, url] of urls.entries()) {
                fetched.push(await fetchMedia(url, join(dir, `url-${i}`)));
            }

            const pick = (...kinds: string[]) => fetched.find((f) => kinds.includes(f.kind));
            const isVisual = (t: MessageRef | null): t is MessageRef =>
                !!t && ["image", "video"].includes(kindOf(t));
            const load = async (t: MessageRef) => ({
                file: await download(t, join(dir, "visual")),
                kind: kindOf(t),
                source: t as MessageRef | null,
            });

            let visual: { file: string; kind: string; source: MessageRef | null } | null = null;
            if (isVisual(own)) visual = await load(own);
            else if (pick("image", "video")) visual = { ...pick("image", "video")!, source: null };
            else if (isVisual(quoted)) visual = await load(quoted);

            let audio = pick("audio")?.file ?? null;
            if (!audio) {
                const holder = [quoted, own].find((t) => t && kindOf(t) === "audio");
                if (holder) audio = await download(holder, join(dir, "audio"));
            }

            if (!visual) {
                await m.reply(audio ? audioOnly(usedPrefix) : usage(usedPrefix));
                return;
            }

            const stc = (await sticker(visual.file, {
                output: join(dir, "sticker.webp"),
                packName,
                authorName,
                emojis: [],
                maxDuration: MAX_SECONDS,
            })) as string;

            const output = join(dir, "sound.ogg");
            const convert = async (
                input: MediaInput,
                options?: ToOpusOptions
            ): Promise<string | null> =>
                (await toOpus(input, { maxSeconds: MAX_SECONDS, output, ...options })) as
                    string | null;
            let sound: string | null = null;

            if (!m.isChannel) {
                if (audio) {
                    sound = await convert(audio);
                } else if (visual.source) {
                    const node =
                        stickerAudioOf(contentOf(visual.source)) ?? recallSound(visual.source.id);
                    const embedded = node
                        ? await sock
                              .downloadToFile(
                                  {
                                      key: keyOf(visual.source),
                                      message: { audioMessage: node },
                                  } as WAMessage,
                                  join(dir, "embedded"),
                                  MAX_DOWNLOAD_BYTES
                              )
                              .catch((e: unknown) => {
                                  global.logger.warn(
                                      { error: (e as Error)?.message },
                                      "Sticker sound skipped"
                                  );
                                  return null;
                              })
                        : null;

                    if (embedded) {
                        sound = (await isOggOpus(embedded)) ? embedded : await convert(embedded);
                    }
                }

                if (!sound && visual.kind === "video") {
                    sound = await convert(visual.file, { optional: true });
                }
            }

            await sock.sendMessage(
                m.chat,
                { sticker: { url: stc }, ...(sound ? { sound: { url: sound } } : {}) },
                { quoted: m }
            );
        });
    } catch (e) {
        const err = e as Error;
        global.logger.error({ error: err?.message, stack: err?.stack }, "Sticker failed");
        await m.reply(`Error: ${err.message}`);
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
