/**
 * @file Quoted message object
 * @module core/message/quoted
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { smsg } from "./wrap.js";
import {
    mediaKeyOf,
    getMediaEnvelope,
    isBaileysId,
    isSelf,
    decode,
    download,
    saveMedia,
} from "./shared.js";
import { messageActions } from "./actions.js";
import { findMedia } from "#lib/converter.js";
import { proto, isJidGroup } from "baileys";

export const createQuotedMessage = (self, ctx, quoted, rawNode, type) => {
    const textNode = typeof rawNode === "string" ? rawNode : rawNode?.text;
    const base = typeof rawNode === "string" ? { text: rawNode } : rawNode || {};
    const out = Object.create(base);
    Object.defineProperties(
        out,
        messageActions(
            () => self.sock,
            (msg) => msg.vM.key
        )
    );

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
                const shared = isJidGroup(this.chat) || this.chat === "status@broadcast";
                return proto.WebMessageInfo.fromObject({
                    key: {
                        fromMe: this.fromMe,
                        remoteJid: this.chat,
                        id: this.id,
                        ...(shared ? { participant: this.sender } : {}),
                    },
                    message: quoted,
                    ...(shared ? { participant: this.sender } : {}),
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
