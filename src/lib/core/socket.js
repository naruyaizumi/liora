/**
 * @file Socket wrapper and connection management for Liora bot
 * @module core/socket
 * @description Thin wrapper over Baileys makeWASocket that adds the few helpers
 * Liora needs: JID decoding, reply, media download, group and name lookups.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import bind from "./store/store.js";
import { makeWASocket, jidNormalizedUser, downloadMediaMessage } from "baileys";

export function naruyaizumi(connectionOptions) {
    const sock = makeWASocket({
        ...connectionOptions,
        cachedGroupMetadata:
            connectionOptions.cachedGroupMetadata ?? (async (jid) => sock.peekGroup(jid)),
    });

    sock.decodeJid = (jid) => {
        if (!jid || typeof jid !== "string") return jid || null;
        if (/^\d+$/.test(jid)) return `${jid}@s.whatsapp.net`;
        return jidNormalizedUser(jid) || jid;
    };

    bind(sock);

    sock.reply = (jid, text = "", quoted, options = {}) =>
        sock.sendMessage(
            jid,
            { text: typeof text === "string" ? text.trim() : String(text || ""), ...options },
            {
                quoted,
                ephemeralExpiration: quoted?.msg?.contextInfo?.expiration || undefined,
            }
        );

    sock.downloadMedia = async (m) => {
        try {
            return await downloadMediaMessage(
                m,
                "buffer",
                {},
                {
                    logger: connectionOptions.logger,
                    reuploadRequest: sock.updateMediaMessage,
                }
            );
        } catch (e) {
            global.logger?.warn({ error: e?.message }, "Media download failed");
            return Buffer.alloc(0);
        }
    };

    if (sock.user?.lid) {
        sock.user.lid = sock.decodeJid(sock.user.lid);
    }

    return sock;
}
