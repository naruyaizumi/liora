/**
 * @file Status handler (group & private)
 * @module plugins/owner/story
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { jidNormalizedUser } from "baileys";
import type { AnyMessageContent } from "baileys";
import { toOpus } from "#lib/converter";
import type {
    LioraSocket,
    PluginHandler,
    QuotedMessage,
    SerializedMessage,
} from "../../types/index.ts";

type SendOptions = NonNullable<Parameters<LioraSocket["sendMessage"]>[2]>;

const STATUS_JID = "status@broadcast";
const GROUP_LINK = /(?:https?:\/\/)?chat\.whatsapp\.com\/([A-Za-z0-9]+)(?:\?\S*)?/i;
const GROUP_JID = /\b\d+(?:-\d+)?@g\.us\b/i;
const KINDS: Record<string, string> = {
    imageMessage: "image",
    videoMessage: "video",
    audioMessage: "audio",
};
const TEXT_OPTS = { backgroundColor: "#000000", font: 0 };
const OPUS_MIME = "audio/ogg; codecs=opus";
const AUDIENCE_TTL = 10 * 60 * 1000;

const isPn = (j: unknown): j is string => typeof j === "string" && j.endsWith("@s.whatsapp.net");
let audienceCache: { at: number; list: string[] } = { at: 0, list: [] };

const mediaKind = (q: QuotedMessage | SerializedMessage): string | null =>
    KINDS[q.mtype] ?? (((q.msg || q) as { mimetype?: string }).mimetype ? "unsupported" : null);

const voiceNote = (buf: Buffer, mime: string): Buffer | Promise<Buffer> =>
    /ogg/i.test(mime) && /opus/i.test(mime) ? buf : (toOpus(buf) as Promise<Buffer>);

const resolveTarget = async (
    sock: LioraSocket,
    m: SerializedMessage,
    input: string
): Promise<{ jid: string; scope: "group" | "private"; rest: string }> => {
    const link = input.match(GROUP_LINK);
    const raw = link ? null : input.match(GROUP_JID);
    const hit = link ?? raw;
    const rest = hit ? input.replace(hit[0], "").trim() : input;
    const jid = link
        ? (await sock.groupGetInviteInfo(link[1])).id
        : raw
          ? raw[0].toLowerCase()
          : m.chat;
    if (jid.endsWith("@g.us")) return { jid, scope: "group", rest };
    if (jid.endsWith("@newsletter")) throw new Error("Channel is not supported");
    return { jid: STATUS_JID, scope: "private", rest };
};

const statusAudience = async (sock: LioraSocket, m: SerializedMessage): Promise<string[]> => {
    if (!audienceCache.list.length || Date.now() - audienceCache.at > AUDIENCE_TTL) {
        const set = new Set<string>();
        const add = (j: unknown) => isPn(j) && set.add(jidNormalizedUser(j));
        const storeContacts = (
            sock.store as unknown as { contacts?: Record<string, unknown> } | undefined
        )?.contacts;
        const sockContacts = (sock as unknown as { contacts?: Record<string, unknown> }).contacts;
        Object.keys(storeContacts ?? sockContacts ?? {}).forEach(add);
        try {
            const groups = await sock.groupFetchAllParticipating();
            for (const g of Object.values(groups)) {
                for (const p of g.participants || [])
                    add(p.phoneNumber ?? (p as { jid?: string }).jid ?? p.id);
            }
        } catch {
            // silent
        }
        audienceCache = { at: Date.now(), list: [...set] };
    }
    const self = sock.user?.id ? jidNormalizedUser(sock.user.id) : null;
    return [...new Set([self, m.sender, ...audienceCache.list].filter(isPn))];
};

const handler: PluginHandler = async (m, { sock, usedPrefix, command, text }) => {
    const q = m.quoted ?? m;
    const kind = mediaKind(q);
    let loading = false;

    try {
        if (kind === "unsupported") {
            await m.reply("Supported: image, video, voice note, text");
            return;
        }

        const { jid, scope, rest } = await resolveTarget(sock, m, (text || "").trim());
        const body = rest || (kind ? "" : m.quoted?.text || "");

        if (!kind && !body) {
            await m.reply(
                `Reply image/video/audio or add text\n` +
                    `${usedPrefix + command} → status here\n` +
                    `${usedPrefix + command} <group link> → group status`
            );
            return;
        }

        await global.loading(m, sock);
        loading = true;

        const [media, viewers] = await Promise.all([
            kind ? q.download() : null,
            scope === "private" ? statusAudience(sock, m) : null,
        ] as const);
        if (kind && !media) throw new Error("Download failed");

        const ctx = scope === "group" ? { contextInfo: { isGroupStatus: true } } : {};
        let content: AnyMessageContent;
        let opts: SendOptions = {};

        if (kind === "audio") {
            const audio = await voiceNote(
                media as Buffer,
                ((q.msg || q) as { mimetype?: string }).mimetype || ""
            );
            content = { audio, mimetype: OPUS_MIME, ptt: true, ...ctx };
        } else if (kind) {
            content = { [kind]: media, caption: body, ...ctx } as AnyMessageContent;
        } else {
            content = { text: body, ...ctx };
            opts = { ...TEXT_OPTS };
        }

        if (viewers) opts = { ...opts, statusJidList: viewers, broadcast: true };

        await sock.sendMessage(jid, content, opts);
        await m.reply(`Sent to ${scope} status`);
    } catch (e) {
        m.reply(`Error: ${(e as Error).message}`);
    } finally {
        if (loading) await global.loading(m, sock, true);
    }
};

handler.help = ["story"];
handler.tags = ["owner"];
handler.command = /^(st|story|sw)$/i;
handler.owner = true;

export default handler;
