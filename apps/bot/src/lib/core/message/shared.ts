/**
 * @file Media and identity helpers for messages
 * @module core/message/shared
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { areJidsSameUser, extractMessageContent } from "baileys";
import type { proto } from "baileys";
import type { LioraSocket, SerializedMessage } from "../../../types/index.ts";

export const MEDIA_TYPES = new Set([
    "imageMessage",
    "videoMessage",
    "audioMessage",
    "stickerMessage",
    "documentMessage",
    "ptvMessage",
]);

export const fastKeys = (o: unknown): string[] =>
    o && typeof o === "object" ? Object.keys(o) : [];

export const mediaKeyOf = (env: unknown): string | null =>
    fastKeys(env).find((k) => MEDIA_TYPES.has(k)) || null;

export const getMediaEnvelope = (
    root: proto.IMessage | null | undefined,
    node: { url?: string; directPath?: string } | null | undefined
): proto.IMessage | null => {
    if (!node || !root) return null;
    const env = node.url || node.directPath ? root : extractMessageContent(root);
    return env && mediaKeyOf(env) ? env : null;
};

export const isBaileysId = (id: string | null | undefined): boolean =>
    !!(id && (id.length === 16 || (id.startsWith?.("3EB0") && id.length === 12)));

export const isSelf = (sock: LioraSocket | undefined, jid: string | null | undefined): boolean => {
    const user = sock?.user;
    if (!jid || !user) return false;
    return [user.id, user.lid].some((id) => id && areJidsSameUser(jid, id));
};

export const decode = <T>(sock: LioraSocket | undefined, raw: T): T | string | null => {
    if (sock?.decodeJid && typeof raw === "string") return sock.decodeJid(raw);
    if (raw && typeof raw === "object" && "decodeJid" in raw) {
        const r = raw as { decodeJid?: () => string };
        if (typeof r.decodeJid === "function") return r.decodeJid();
    }
    return raw;
};

export const download = async (
    sock: LioraSocket | undefined,
    msg: SerializedMessage | null | undefined
): Promise<Buffer> => {
    if (!msg || !sock?.downloadMedia) return Buffer.alloc(0);
    const data = await sock.downloadMedia(msg);
    return Buffer.isBuffer(data) ? data : Buffer.alloc(0);
};

export const saveMedia = async (
    sock: LioraSocket | undefined,
    msg: SerializedMessage,
    file: string,
    maxBytes?: number
): Promise<string> => {
    if (!sock?.downloadToFile) throw new Error("Connection not available");
    return sock.downloadToFile(msg, file, maxBytes);
};
