/**
 * @file Message serialization and prototype extension
 * @module core/message
 * @description Extends WhatsApp WebMessageInfo prototype with utility methods
 * and properties for enhanced message handling in Liora bot.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { smsg } from "./smsg.js";
import { findMedia } from "#lib/converter.js";
import {
    proto,
    areJidsSameUser,
    extractMessageContent,
    getContentType,
    getInteractiveResponse,
    isJidGroup,
    isJidNewsletter,
} from "baileys";

const MEDIA_TYPES = new Set([
    "imageMessage",
    "videoMessage",
    "audioMessage",
    "stickerMessage",
    "documentMessage",
]);

const fastKeys = (o) => (o && typeof o === "object" ? Object.keys(o) : []);

const mediaKeyOf = (env) => fastKeys(env).find((k) => MEDIA_TYPES.has(k)) || null;

const getMediaEnvelope = (root, node) => {
    if (!node) return null;
    const env = node?.url || node?.directPath ? root : extractMessageContent(root);
    return env && mediaKeyOf(env) ? env : null;
};

const isBaileysId = (id) =>
    !!(id && (id.length === 16 || (id.startsWith?.("3EB0") && id.length === 12)));

const isSelf = (sock, jid) => {
    const user = sock?.user;
    if (!jid || !user) return false;
    return [user.id, user.lid].some((id) => id && areJidsSameUser(jid, id));
};

const decode = (sock, raw) => {
    if (sock?.decodeJid) return sock.decodeJid(raw);
    if (typeof raw?.decodeJid === "function") return raw.decodeJid();
    return raw;
};

const download = async (sock, msg) => {
    if (!msg || !sock?.downloadMedia) return Buffer.alloc(0);
    const data = await sock.downloadMedia(msg);
    return Buffer.isBuffer(data) ? data : Buffer.alloc(0);
};

const saveMedia = async (sock, msg, file, maxBytes) => {
    if (!sock?.downloadToFile) throw new Error("Connection not available");
    return sock.downloadToFile(msg, file, maxBytes);
};

const createQuotedMessage = (self, ctx, quoted, rawNode, type) => {
    const textNode = typeof rawNode === "string" ? rawNode : rawNode?.text;
    const base = typeof rawNode === "string" ? { text: rawNode } : rawNode || {};
    const out = Object.create(base);

    return Object.defineProperties(out, {
        mtype: {
            get: () => type,
            enumerable: true,
        },
        mediaMessage: {
            get() {
                return getMediaEnvelope(quoted, rawNode);
            },
            enumerable: true,
        },
        mediaType: {
            get() {
                const env = this.mediaMessage;
                return env ? mediaKeyOf(env) : null;
            },
            enumerable: true,
        },
        id: {
            get: () => ctx.stanzaId || null,
            enumerable: true,
        },
        chat: {
            get: () => ctx.remoteJid || self.chat,
            enumerable: true,
        },
        isBaileys: {
            get() {
                return isBaileysId(this.id);
            },
            enumerable: true,
        },
        sender: {
            get() {
                return decode(self.sock, ctx.participant || this.chat || "");
            },
            enumerable: true,
        },
        fromMe: {
            get() {
                return isSelf(self.sock, this.sender);
            },
            enumerable: true,
        },
        text: {
            get() {
                return (
                    textNode || this.caption || this.contentText || this.selectedDisplayText || ""
                );
            },
            enumerable: true,
        },
        mentionedJid: {
            get() {
                return rawNode?.contextInfo?.mentionedJid || [];
            },
            enumerable: true,
        },
        name: {
            get() {
                const s = this.sender;
                if (!s) return "";
                return self.sock?.getName ? self.sock.getName(s) : "";
            },
            enumerable: true,
        },
        vM: {
            get() {
                return proto.WebMessageInfo.fromObject({
                    key: {
                        fromMe: this.fromMe,
                        remoteJid: this.chat,
                        id: this.id,
                    },
                    message: quoted,
                    ...(self.isGroup ? { participant: this.sender } : {}),
                });
            },
            enumerable: true,
        },
        download: {
            async value() {
                if (!this.mediaType) return Buffer.alloc(0);
                return download(self.sock, this.vM);
            },
            enumerable: true,
            configurable: true,
        },
        media: {
            get: () => findMedia(quoted),
        },
        saveTo: {
            value(file, maxBytes) {
                return saveMedia(self.sock, this.vM, file, maxBytes);
            },
        },
        reply: {
            value(text, chatId, options = {}) {
                if (!self.sock?.reply) {
                    return Promise.reject(new Error("Connection not available"));
                }
                return self.sock.reply(chatId || this.chat, text, this.vM, options);
            },
            enumerable: true,
        },
        copy: {
            value() {
                if (!self.sock) throw new Error("Connection not available");
                const M = proto.WebMessageInfo;
                return smsg(self.sock, M.fromObject(M.toObject(this.vM)));
            },
            enumerable: true,
        },
        forward: {
            value(jid, force = false, options = {}) {
                if (!self.sock?.sendMessage) {
                    return Promise.reject(new Error("Connection not available"));
                }
                return self.sock.sendMessage(jid, { forward: this.vM, force, ...options }, options);
            },
            enumerable: true,
        },
        delete: {
            value() {
                if (!self.sock?.sendMessage) {
                    return Promise.reject(new Error("Connection not available"));
                }
                return self.sock.sendMessage(this.chat, { delete: this.vM.key });
            },
            enumerable: true,
        },
    });
};

export function serialize() {
    return Object.defineProperties(proto.WebMessageInfo.prototype, {
        sock: {
            value: undefined,
            enumerable: false,
            writable: true,
        },

        id: {
            get() {
                return this.key?.id || null;
            },
            enumerable: true,
        },

        isBaileys: {
            get() {
                return isBaileysId(this.id);
            },
            enumerable: true,
        },

        chat: {
            get() {
                const skdm = this.message?.senderKeyDistributionMessage?.groupId;
                const raw =
                    this.key?.remoteJid || (skdm && skdm !== "status@broadcast" ? skdm : "") || "";
                return decode(this.sock, raw);
            },
            enumerable: true,
        },

        isChannel: {
            get() {
                return !!isJidNewsletter(this.chat);
            },
            enumerable: true,
        },

        isGroup: {
            get() {
                return !!isJidGroup(this.chat);
            },
            enumerable: true,
        },

        sender: {
            get() {
                const myId = this.sock?.user?.id;
                const cand =
                    (this.key?.fromMe && myId) ||
                    this.participant ||
                    this.key?.participant ||
                    this.chat ||
                    "";
                return decode(this.sock, cand);
            },
            enumerable: true,
        },

        fromMe: {
            get() {
                return !!(this.key?.fromMe || isSelf(this.sock, this.sender));
            },
            enumerable: true,
        },

        mtype: {
            get() {
                return getContentType(this.message) || "";
            },
            enumerable: true,
        },

        msg: {
            get() {
                if (!this.message) return null;
                const type = this.mtype;
                return type ? this.message[type] : null;
            },
            enumerable: true,
        },

        mediaMessage: {
            get() {
                if (!this.message) return null;
                return getMediaEnvelope(this.message, this.msg);
            },
            enumerable: true,
        },

        mediaType: {
            get() {
                const env = this.mediaMessage;
                return env ? mediaKeyOf(env) : null;
            },
            enumerable: true,
        },

        quoted: {
            get() {
                const baseMsg = this.msg;
                const ctx = baseMsg?.contextInfo;
                const quoted = ctx?.quotedMessage;

                if (!baseMsg || !ctx || !quoted) return null;

                const type = fastKeys(quoted)[0];
                if (!type) return null;

                return createQuotedMessage(this, ctx, quoted, quoted[type], type);
            },
            enumerable: true,
        },

        text: {
            get() {
                const msg = this.msg;
                if (!msg) return "";
                if (typeof msg === "string") return msg;
                const primary = msg.text || msg.caption || msg.contentText;
                if (primary) return primary;

                const reply = getInteractiveResponse(this);
                if (reply?.id) return String(reply.id);

                return msg.selectedDisplayText || msg.hydratedTemplate?.hydratedContentText || "";
            },
            enumerable: true,
        },

        mentionedJid: {
            get() {
                const arr = this.msg?.contextInfo?.mentionedJid;
                return Array.isArray(arr) && arr.length ? arr : [];
            },
            enumerable: true,
        },

        name: {
            get() {
                const pn = this.pushName;
                if (pn != null && pn !== "") return pn;
                const sender = this.sender;
                if (!sender) return "";
                return this.sock?.getName ? this.sock.getName(sender) : "";
            },
            enumerable: true,
        },

        download: {
            async value() {
                if (!this.mediaType) return Buffer.alloc(0);
                return download(this.sock, this);
            },
            enumerable: true,
            configurable: true,
        },

        media: {
            get() {
                return findMedia(this.message);
            },
        },

        saveTo: {
            value(file, maxBytes) {
                return saveMedia(this.sock, this, file, maxBytes);
            },
        },

        reply: {
            value(text, chatId, options = {}) {
                if (!this.sock?.reply) {
                    return Promise.reject(new Error("Connection not available"));
                }
                return this.sock.reply(chatId || this.chat, text, this, options);
            },
            enumerable: true,
        },

        copy: {
            value() {
                if (!this.sock) throw new Error("Connection not available");
                const M = proto.WebMessageInfo;
                return smsg(this.sock, M.fromObject(M.toObject(this)));
            },
            enumerable: true,
        },

        forward: {
            value(jid, force = false, options = {}) {
                if (!this.sock?.sendMessage) {
                    return Promise.reject(new Error("Connection not available"));
                }
                return this.sock.sendMessage(jid, { forward: this, force, ...options }, options);
            },
            enumerable: true,
        },

        getQuotedObj: {
            value() {
                const q = this.quoted;
                if (!q?.id || !this.sock) return null;

                try {
                    return smsg(this.sock, proto.WebMessageInfo.fromObject(q.vM));
                } catch {
                    return null;
                }
            },
            enumerable: true,
        },

        getQuotedMessage: {
            get() {
                return this.getQuotedObj;
            },
            enumerable: true,
        },

        delete: {
            value() {
                if (!this.sock?.sendMessage) {
                    return Promise.reject(new Error("Connection not available"));
                }
                return this.sock.sendMessage(this.chat, { delete: this.key });
            },
            enumerable: true,
        },
    });
}
