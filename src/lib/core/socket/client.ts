/**
 * @file Socket creation and socket helpers
 * @module core/socket/client
 * @description Thin wrapper over Baileys makeWASocket that adds the few helpers
 * Liora needs: JID decoding, reply, media download, group and name lookups.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import bind from "./groups.ts";
import { bindEngine } from "./events.ts";
import { attachMessaging } from "./send.ts";
import { findMedia, saveTo } from "#lib/converter";
import { stat } from "node:fs/promises";
import type { Readable } from "node:stream";
import { makeWASocket, jidNormalizedUser, downloadMediaMessage } from "baileys";
import type {
    AnyMessageContent,
    MessageRelayOptions,
    UserFacingSocketConfig,
    WAMessage,
    proto,
} from "baileys";
import type {
    LioraSocket,
    MessageSendOptions,
    MessageStore,
    SerializedMessage,
} from "../../../types/index.ts";
import type { socketConfig } from "./options.ts";

const MAX_BUFFERED_BYTES = 100 * 1024 * 1024;

export function naruyaizumi(
    connectionOptions: ReturnType<typeof socketConfig> & {
        cachedGroupMetadata?: UserFacingSocketConfig["cachedGroupMetadata"];
    },
    db: MessageStore
): LioraSocket {
    const sock = makeWASocket({
        ...connectionOptions,
        getMessage: (key: proto.IMessageKey) =>
            db.getMessage(key, sock.signalRepository?.lidMapping),
        cachedGroupMetadata:
            connectionOptions.cachedGroupMetadata ?? (async (jid: string) => sock.peekGroup(jid)),
    } as UserFacingSocketConfig) as LioraSocket;

    sock.decodeJid = (jid: string | null): string | null => {
        if (!jid || typeof jid !== "string") return jid || null;
        if (/^\d+$/.test(jid)) return `${jid}@s.whatsapp.net`;
        return jidNormalizedUser(jid) || jid;
    };

    db.bind(sock.ev);
    sock.store = db;
    sock.storedMessages = (chat: string, limit: number) => db.recent(chat, limit);

    const relayMessage = sock.relayMessage;
    sock.relayMessage = async (
        jid: string,
        message: proto.IMessage,
        options: MessageRelayOptions
    ) => {
        const id = await relayMessage(jid, message, options);
        if (!options?.participant) db.remember(jid, id, message);
        return id;
    };

    bind(sock, db);
    attachMessaging(sock, db);
    bindEngine(sock, db);

    sock.reply = (
        jid: string,
        text: unknown = "",
        quoted?: WAMessage | null,
        options: MessageSendOptions = {}
    ) =>
        sock.sendMessage(
            jid,
            {
                text: typeof text === "string" ? text.trim() : String(text || ""),
                ...options,
            } as AnyMessageContent,
            {
                quoted: quoted || undefined,
                ephemeralExpiration:
                    (
                        quoted as
                            | (WAMessage & { msg?: { contextInfo?: proto.IContextInfo } })
                            | null
                            | undefined
                    )?.msg?.contextInfo?.expiration || undefined,
            }
        );

    const fetchContent = (m: WAMessage, type: "stream" | "buffer") =>
        downloadMediaMessage(
            m,
            type,
            {},
            {
                logger: connectionOptions.logger,
                reuploadRequest: sock.updateMediaMessage,
            }
        );

    sock.downloadToFile = async (
        m: SerializedMessage | WAMessage,
        file: string,
        maxBytes?: number
    ): Promise<string> => {
        const hit = findMedia(m?.message);
        if (!hit) throw new Error("Reply to a media message");

        if (maxBytes && Number(hit.content.fileLength?.toString() || 0) > maxBytes) {
            throw new Error(`Media exceeds ${Math.round(maxBytes / 1048576)} MB`);
        }

        const stream = (await fetchContent(
            {
                key: m.key,
                message: { [hit.type]: hit.content },
            } as WAMessage,
            "stream"
        )) as unknown as Readable;

        await saveTo(stream, file, maxBytes);
        if (!(await stat(file)).size) throw new Error("Download failed");

        return file;
    };

    sock.downloadMedia = async (m: SerializedMessage | WAMessage | null | undefined) => {
        const size = Number(findMedia(m?.message)?.content.fileLength?.toString() || 0);
        if (size > MAX_BUFFERED_BYTES) {
            global.logger?.warn({ size }, "Media too large to buffer, use saveTo");
            return Buffer.alloc(0);
        }

        try {
            return (await fetchContent(m as WAMessage, "buffer")) as Buffer;
        } catch (e) {
            global.logger?.warn({ error: (e as Error)?.message }, "Media download failed");
            return Buffer.alloc(0);
        }
    };

    return sock;
}
