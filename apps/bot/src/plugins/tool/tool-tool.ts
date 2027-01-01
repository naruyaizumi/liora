/**
 * @file Media tools (convert and resend)
 * @module plugins/tools/tool
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { generateWAMessageFromContent } from "baileys";
import type { AnyMessageContent, proto } from "baileys";
import { join } from "node:path";
import { runJob, sniff, toGif, toMp3, toMp4, toOpus } from "#lib/converter";
import type { MediaHit } from "#lib/converter";
import { safeFetch } from "#lib/fetch";
import type {
    LioraSocket,
    PluginHandler,
    QuotedMessage,
    SerializedMessage,
} from "../../types/index.ts";

const TEXT_TYPES = new Set(["conversation", "extendedTextMessage"]);
const OPUS_MIME = "audio/ogg; codecs=opus";
const URL_RE = /https?:\/\/[^\s<>"')]+/i;
const MAX_BYTES = 100 * 1024 * 1024;
const FETCH_OPTIONS = { maxBytes: MAX_BYTES, timeoutMs: 30_000, deadlineMs: 180_000 };

type MessageRef = QuotedMessage | SerializedMessage;

interface ToolContext {
    m: SerializedMessage;
    sock: LioraSocket;
    dir: string;
    rest: string[];
}

const inspect = async (
    file: string,
    hint?: string
): Promise<{ mime: string; ext: string; kind: string }> => {
    const type = await sniff(file);
    const fallback =
        hint && hint !== "application/octet-stream" ? hint : "application/octet-stream";
    const mime = type?.mime ?? fallback;
    return { mime, ext: type?.ext ?? "bin", kind: mime.split("/")[0] };
};

const asMp4 = (file: string, mime: string, dir: string): string | Promise<string> =>
    mime === "video/mp4"
        ? file
        : (toMp4(file, { output: join(dir, "output.mp4") }) as Promise<string>);

const audioMime = (mime: string, ext: string): string => {
    if (ext === "opus" || mime === "audio/ogg") return OPUS_MIME;
    if (/^audio\/(x-)?m4a$/.test(mime)) return "audio/mp4";
    return mime;
};

const autoContent = async (
    file: string,
    dir: string,
    { name, hint }: { name?: string | null; hint?: string } = {}
): Promise<AnyMessageContent> => {
    const { mime, ext, kind } = await inspect(file, hint);
    const media = { url: file };

    if (mime === "image/webp") return { sticker: media };
    if (mime === "image/gif") {
        const url = (await toGif(file, { output: join(dir, "output.mp4") })) as string;
        return { video: { url }, gifPlayback: true };
    }
    if (kind === "image") return { image: media };
    if (kind === "video") return { video: { url: await asMp4(file, mime, dir) } };
    if (kind === "audio") return { audio: media, mimetype: audioMime(mime, ext) };
    return { document: media, mimetype: mime, fileName: name || `file.${ext}` };
};

const mediaMessage = (m: SerializedMessage): MessageRef => {
    const q = m.quoted ?? m;

    if (!q.media) {
        const wrong = q.mtype && !TEXT_TYPES.has(q.mtype);
        throw new Error(wrong ? `Unsupported message (${q.mtype})` : "Reply to a media message");
    }

    return q;
};

const originalKind = (
    m: SerializedMessage,
    allowed: string[]
): { kind: string; mimetype: string; ptt: boolean } => {
    const q = mediaMessage(m);
    const { mimetype = "", ptt } = (q.media as MediaHit).content as {
        mimetype?: string;
        ptt?: boolean;
    };
    const mime = mimetype.split(";")[0].trim();
    const kind = mime.split("/")[0];

    if (!allowed.includes(kind)) throw new Error(`Supported: ${allowed.join(", ")}`);
    if (kind === "video" && mime !== "video/mp4") throw new Error("Only MP4 video");

    return { kind, mimetype, ptt: !!ptt };
};

const original = async (
    m: SerializedMessage,
    allowed: string[]
): Promise<{ buffer: Buffer; kind: string; mimetype: string; ptt: boolean }> => {
    const q = mediaMessage(m);
    const info = originalKind(m, allowed);

    const buffer = await q.download();
    if (!buffer.length) throw new Error("Download failed");

    return { buffer, ...info };
};

const source = async (
    _sock: LioraSocket,
    m: SerializedMessage,
    dir: string,
    allowed?: string[]
): Promise<{ file: string; name: string | null; mime: string; ext: string; kind: string }> => {
    const q = mediaMessage(m);

    const file = await q.saveTo(join(dir, "source"), MAX_BYTES);

    const info = await inspect(file);
    if (allowed && !allowed.includes(info.kind)) {
        throw new Error(`Supported: ${allowed.join(", ")}`);
    }

    return {
        file,
        name: (q.media as MediaHit).content.fileName as string | null,
        ...info,
    };
};

const voiceNote = async (file: string, dir: string): Promise<AnyMessageContent> => ({
    audio: {
        url: (await toOpus(file, { maxSeconds: 0, output: join(dir, "output.ogg") })) as string,
    },
    mimetype: OPUS_MIME,
    ptt: true,
});

const VIEW_ONCE_TYPES = new Set([
    "viewOnceMessage",
    "viewOnceMessageV2",
    "viewOnceMessageV2Extension",
]);

const hasViewOnce = (node: unknown, depth = 0): boolean => {
    if (!node || typeof node !== "object" || ArrayBuffer.isView(node) || depth > 5) return false;
    if ((node as { viewOnce?: unknown }).viewOnce === true) return true;
    return Object.entries(node).some(
        ([key, value]) =>
            key !== "quotedMessage" && (VIEW_ONCE_TYPES.has(key) || hasViewOnce(value, depth + 1))
    );
};

const isViewOnce = (q: MessageRef | null | undefined): boolean =>
    VIEW_ONCE_TYPES.has(q?.mtype ?? "") ||
    (q?.media as MediaHit | null | undefined)?.content.viewOnce === true ||
    hasViewOnce(q?.message) ||
    hasViewOnce((q as QuotedMessage | null | undefined)?.vM?.message);

const viewOnceInner = (message: unknown): proto.IMessage | null | undefined => {
    const msg = message as proto.IMessage | null | undefined;
    return (
        msg?.viewOnceMessage?.message ??
        msg?.viewOnceMessageV2?.message ??
        msg?.viewOnceMessageV2Extension?.message
    );
};

const actions: Record<string, (ctx: ToolContext) => Promise<AnyMessageContent | null>> = {
    async ptt({ m, sock, dir }) {
        const { file } = await source(sock, m, dir, ["audio", "video"]);
        return voiceNote(file, dir);
    },

    async mp3({ m, sock, dir }) {
        const { file } = await source(sock, m, dir, ["audio", "video"]);
        const url = (await toMp3(file, { output: join(dir, "output.mp3") })) as string;
        return { audio: { url }, mimetype: "audio/mpeg" };
    },

    async ptv({ m }) {
        const { buffer } = await original(m, ["video"]);
        return { video: buffer, ptv: true };
    },

    async gif({ m, sock, dir }) {
        const q = mediaMessage(m);
        if (((q.media as MediaHit).content as { mimetype?: string }).mimetype === "image/gif") {
            const { file } = await source(sock, m, dir);
            const url = (await toGif(file, { output: join(dir, "output.mp4") })) as string;
            return { video: { url }, gifPlayback: true };
        }
        const { buffer } = await original(m, ["video"]);
        return { video: buffer, gifPlayback: true };
    },

    async viewonce({ m, sock, dir, rest }) {
        return actions.vo({ m, sock, dir, rest });
    },

    async vo({ m, sock }) {
        const quoted = m.quoted ?? m;
        if (!quoted.media && (quoted.text || isViewOnce(quoted))) {
            if (isViewOnce(quoted))
                throw new Error("That text is already view once, use rvo to read it");
            const mentionedJid = quoted.mentionedJid?.length ? quoted.mentionedJid : null;
            // Baileys { text, viewOnce: true } wraps in viewOnceMessage (V1) without
            // the inline flag or stanza meta, so clients unwrap it as plain text.
            // View once text needs the V2 extension wrapper plus the meta node.
            const full = generateWAMessageFromContent(
                m.chat,
                {
                    viewOnceMessageV2Extension: {
                        message: {
                            extendedTextMessage: {
                                text: quoted.text,
                                viewOnce: true,
                                ...(mentionedJid ? { contextInfo: { mentionedJid } } : {}),
                            },
                        },
                    },
                    messageContextInfo: {
                        messageSecret: crypto.getRandomValues(new Uint8Array(32)),
                    },
                },
                { userJid: sock.user!.id, quoted: m }
            );
            await sock.relayMessage(m.chat, full.message!, {
                messageId: full.key.id as string,
                additionalNodes: [{ tag: "meta", attrs: { view_once: "true" } }],
            });
            return null;
        }
        const q = mediaMessage(m);
        if (isViewOnce(q)) throw new Error("That media is already view once, use rvo to read it");
        const { buffer, kind, mimetype, ptt } = await original(m, ["image", "video", "audio"]);
        const { caption } = (q.media as MediaHit).content as { caption?: string };
        if (kind === "audio") return { audio: buffer, mimetype, ptt, viewOnce: true };
        return {
            [kind]: buffer,
            mimetype,
            ...(caption ? { caption } : {}),
            viewOnce: true,
        } as AnyMessageContent;
    },

    async rvo({ m, sock }) {
        const quoted = m.quoted ?? m;
        if (!quoted.media && isViewOnce(quoted)) {
            const stored = m.quoted ? sock.store?.find(m.chat, quoted.id) : null;
            const inner =
                viewOnceInner(stored?.message) ??
                viewOnceInner((quoted as QuotedMessage).vM?.message) ??
                viewOnceInner(quoted.message);
            const text =
                quoted.text || inner?.conversation || inner?.extendedTextMessage?.text || "";
            if (!text) throw new Error("Reply to a view once message first");
            const mentionedJid = quoted.mentionedJid?.length
                ? quoted.mentionedJid
                : inner?.extendedTextMessage?.contextInfo?.mentionedJid;
            const mentions = mentionedJid?.length ? { mentions: mentionedJid } : {};
            return { text, ...mentions };
        }
        const q = mediaMessage(m);
        if (!isViewOnce(q)) throw new Error("Reply to a view once message first");
        const { kind, mimetype, ptt } = originalKind(m, ["image", "video", "audio"]);
        const stored = m.quoted ? sock.store?.find(m.chat, q.id) : null;
        let buffer = stored?.message ? await sock.downloadMedia(stored) : Buffer.alloc(0);
        if (!buffer.length) buffer = await q.download();
        if (!buffer.length) throw new Error("Download failed");
        const { caption } = (q.media as MediaHit).content as { caption?: string };
        if (kind === "audio") return { audio: buffer, mimetype, ptt };
        return { [kind]: buffer, mimetype, ...(caption ? { caption } : {}) } as AnyMessageContent;
    },

    async media({ m, sock, dir }) {
        const { file, name } = await source(sock, m, dir);
        return autoContent(file, dir, { name });
    },

    async get({ m, sock, dir, rest }) {
        const argUrl = rest.join(" ").match(URL_RE)?.[0];
        const q = m.quoted;

        if (!argUrl && q?.media) {
            const { file, name } = await source(sock, m, dir);
            return autoContent(file, dir, { name });
        }

        const url = argUrl ?? q?.text?.match(URL_RE)?.[0];
        if (!url) throw new Error("Reply to a media message or provide a link");

        const file = join(dir, "source");
        const { fileName, contentType } = await safeFetch(url, { ...FETCH_OPTIONS, file });

        return autoContent(file, dir, { name: fileName, hint: contentType.split(";")[0].trim() });
    },
};

const usage = (prefix: string, command: string): string =>
    `*Media Tools*\n\n` +
    `*Usage:*\n` +
    `│ • ${prefix + command} ptt - Audio/video to voice note\n` +
    `│ • ${prefix + command} mp3 - Audio/video to MP3\n` +
    `│ • ${prefix + command} ptv - Video to video note\n` +
    `│ • ${prefix + command} gif - Video to GIF\n` +
    `│ • ${prefix + command} vo - Image/video/audio/text to view once\n` +
    `│ • ${prefix + command} rvo - Reply to view once media/text to read it as regular media/text\n` +
    `│ • ${prefix + command} media - Document to regular media\n` +
    `│ • ${prefix + command} get <link> - Download & resend any media\n\n` +
    `*Note:* Reply to the media/text (get also works on a reply to a link)`;

const handler: PluginHandler = async (m, { sock, args, usedPrefix, command }) => {
    const name = (args[0] || "").toLowerCase();
    if (!Object.hasOwn(actions, name)) {
        await m.reply(usage(usedPrefix, command));
        return;
    }

    try {
        await global.loading(m, sock);
        await runJob(async (dir) => {
            const content = await actions[name]({ m, sock, dir, rest: args.slice(1) });
            if (content) await sock.sendMessage(m.chat, content, { quoted: m });
        });
    } catch (e) {
        const err = e as Error;
        global.logger.error({ error: err?.message, stack: err?.stack }, "tools failed");
        await m.reply(`Error: ${err.message}`);
    } finally {
        await global.loading(m, sock, true);
    }
};

handler.help = ["tool"];
handler.tags = ["tools"];
handler.command = /^(to|tool)$/i;

export default handler;
