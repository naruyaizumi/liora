/**
 * @file Getters and methods added to incoming messages
 * @module core/message/prototype
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { smsg } from "./wrap.js";
import {
    fastKeys,
    mediaKeyOf,
    getMediaEnvelope,
    isBaileysId,
    isSelf,
    decode,
    download,
    saveMedia,
} from "./shared.js";
import { messageActions } from "./actions.js";
import { createQuotedMessage } from "./quoted.js";
import { findMedia } from "#lib/converter.js";
import {
    proto,
    getContentType,
    getInteractiveResponse,
    isJidGroup,
    isJidNewsletter,
} from "baileys";

export function serialize() {
    Object.defineProperties(
        proto.WebMessageInfo.prototype,
        messageActions(
            (msg) => msg.sock,
            (msg) => msg.key
        )
    );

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
