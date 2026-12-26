/**
 * @file Socket wrapper and connection management for Liora bot
 * @module core/socket
 * @description Thin wrapper over Baileys makeWASocket that adds the few helpers
 * Liora needs: JID decoding, reply, media download, group and name lookups.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import bind from "./store/store.js";
import { bindEngine } from "./events/index.js";
import { attachMessaging } from "./messaging.js";
import { findMedia, saveTo } from "#lib/converter.js";
import { stat } from "node:fs/promises";
import { makeWASocket, jidNormalizedUser, downloadMediaMessage } from "baileys";

export function naruyaizumi(connectionOptions, db) {
    const sock = makeWASocket({
        ...connectionOptions,
        getMessage: (key) => db.getMessage(key, sock.signalRepository?.lidMapping),
        cachedGroupMetadata:
            connectionOptions.cachedGroupMetadata ?? (async (jid) => sock.peekGroup(jid)),
    });

    sock.decodeJid = (jid) => {
        if (!jid || typeof jid !== "string") return jid || null;
        if (/^\d+$/.test(jid)) return `${jid}@s.whatsapp.net`;
        return jidNormalizedUser(jid) || jid;
    };

    db.bind(sock.ev);
    sock.store = db;
    sock.storedMessages = (chat, limit) => db.recent(chat, limit);

    const relayMessage = sock.relayMessage;
    sock.relayMessage = async (jid, message, options) => {
        const id = await relayMessage(jid, message, options);
        if (!options?.participant) db.remember(jid, id, message);
        return id;
    };

    bind(sock, db);
    attachMessaging(sock, db);
    bindEngine(sock, db);

    sock.reply = (jid, text = "", quoted, options = {}) =>
        sock.sendMessage(
            jid,
            { text: typeof text === "string" ? text.trim() : String(text || ""), ...options },
            {
                quoted,
                ephemeralExpiration: quoted?.msg?.contextInfo?.expiration || undefined,
            }
        );

    const fetchContent = (m, type) =>
        downloadMediaMessage(
            m,
            type,
            {},
            {
                logger: connectionOptions.logger,
                reuploadRequest: sock.updateMediaMessage,
            }
        );

    sock.downloadToFile = async (m, file, maxBytes) => {
        const hit = findMedia(m?.message);
        if (!hit) throw new Error("Reply to a media message");

        if (maxBytes && Number(hit.content.fileLength?.toString() || 0) > maxBytes) {
            throw new Error(`Media exceeds ${Math.round(maxBytes / 1048576)} MB`);
        }

        const stream = await fetchContent(
            { key: m.key, message: { [hit.type]: hit.content } },
            "stream"
        );

        await saveTo(stream, file, maxBytes);
        if (!(await stat(file)).size) throw new Error("Download failed");

        return file;
    };

    sock.downloadMedia = async (m) => {
        try {
            return await fetchContent(m, "buffer");
        } catch (e) {
            global.logger?.warn({ error: e?.message }, "Media download failed");
            return Buffer.alloc(0);
        }
    };

    return sock;
}
