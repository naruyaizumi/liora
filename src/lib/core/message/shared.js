/**
 * @file Media and identity helpers for messages
 * @module core/message/shared
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { areJidsSameUser, extractMessageContent } from "baileys";

export const MEDIA_TYPES = new Set([
    "imageMessage",
    "videoMessage",
    "audioMessage",
    "stickerMessage",
    "documentMessage",
    "ptvMessage",
]);

export const fastKeys = (o) => (o && typeof o === "object" ? Object.keys(o) : []);

export const mediaKeyOf = (env) => fastKeys(env).find((k) => MEDIA_TYPES.has(k)) || null;

export const getMediaEnvelope = (root, node) => {
    if (!node) return null;
    const env = node?.url || node?.directPath ? root : extractMessageContent(root);
    return env && mediaKeyOf(env) ? env : null;
};

export const isBaileysId = (id) =>
    !!(id && (id.length === 16 || (id.startsWith?.("3EB0") && id.length === 12)));

export const isSelf = (sock, jid) => {
    const user = sock?.user;
    if (!jid || !user) return false;
    return [user.id, user.lid].some((id) => id && areJidsSameUser(jid, id));
};

export const decode = (sock, raw) => {
    if (sock?.decodeJid) return sock.decodeJid(raw);
    if (typeof raw?.decodeJid === "function") return raw.decodeJid();
    return raw;
};

export const download = async (sock, msg) => {
    if (!msg || !sock?.downloadMedia) return Buffer.alloc(0);
    const data = await sock.downloadMedia(msg);
    return Buffer.isBuffer(data) ? data : Buffer.alloc(0);
};

export const saveMedia = async (sock, msg, file, maxBytes) => {
    if (!sock?.downloadToFile) throw new Error("Connection not available");
    return sock.downloadToFile(msg, file, maxBytes);
};
