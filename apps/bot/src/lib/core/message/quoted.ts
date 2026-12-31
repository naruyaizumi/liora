/**
 * @file Quoted message object
 * @module core/message/quoted
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { smsg } from "./wrap.ts";
import {
    mediaKeyOf,
    getMediaEnvelope,
    isBaileysId,
    isSelf,
    decode,
    download,
    saveMedia,
} from "./shared.ts";
import { messageActions } from "./actions.ts";
import type { ActionMessage } from "./actions.ts";
import { findMedia } from "#lib/converter";
import { proto, isJidGroup } from "baileys";
import type { WAMessage } from "baileys";
import type { MessageSendOptions, QuotedMessage, SerializedMessage } from "../../../types/index.ts";

/** Internal shape of the quoted-message object being constructed. */
interface QuotedObject extends ActionMessage {
    id: string | null;
    sender: string;
    fromMe: boolean;
    text: string;
    caption?: string;
    contentText?: string;
    selectedDisplayText?: string;
    mediaType: string | null;
    mediaMessage: proto.IMessage | null;
    vM: WAMessage;
}

export const createQuotedMessage = (
    self: SerializedMessage,
    ctx: proto.IContextInfo,
    quoted: proto.IMessage,
    rawNode: unknown,
    type: string
): QuotedMessage => {
    const rawRecord = (rawNode ?? {}) as Record<string, unknown>;
    const textNode = typeof rawNode === "string" ? rawNode : (rawRecord.text as string | undefined);
    const base = typeof rawNode === "string" ? { text: rawNode } : rawRecord;
    const out = Object.create(base) as QuotedObject;
    Object.defineProperties(
        out,
        messageActions(
            () => self.sock,
            (msg) => (msg as unknown as { vM: WAMessage }).vM.key
        )
    );

    return Object.defineProperties(out, {
        mtype: {
            get: () => type,
            enumerable: true,
        },
        mediaMessage: {
            get(this: QuotedObject) {
                return getMediaEnvelope(quoted, rawRecord as { url?: string; directPath?: string });
            },
            enumerable: true,
        },
        mediaType: {
            get(this: QuotedObject) {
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
            get(this: QuotedObject) {
                return isBaileysId(this.id);
            },
            enumerable: true,
        },
        sender: {
            get(this: QuotedObject) {
                return decode(self.sock, ctx.participant || this.chat || "");
            },
            enumerable: true,
        },
        fromMe: {
            get(this: QuotedObject) {
                return isSelf(self.sock, this.sender);
            },
            enumerable: true,
        },
        text: {
            get(this: QuotedObject) {
                return (
                    textNode ||
                    (this.caption as string | undefined) ||
                    (this.contentText as string | undefined) ||
                    (this.selectedDisplayText as string | undefined) ||
                    ""
                );
            },
            enumerable: true,
        },
        mentionedJid: {
            get: () =>
                (rawRecord.contextInfo as proto.IContextInfo | undefined)?.mentionedJid || [],
            enumerable: true,
        },
        name: {
            get(this: QuotedObject) {
                const s = this.sender;
                if (!s) return "";
                return self.sock?.getName ? self.sock.getName(s) : "";
            },
            enumerable: true,
        },
        vM: {
            get(this: QuotedObject) {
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
            async value(this: QuotedObject) {
                if (!this.mediaType) return Buffer.alloc(0);
                return download(self.sock, this.vM as unknown as Parameters<typeof download>[1]);
            },
            enumerable: true,
            configurable: true,
        },
        media: {
            get: () => findMedia(quoted),
        },
        saveTo: {
            value(this: QuotedObject, file: string, maxBytes?: number) {
                return saveMedia(
                    self.sock,
                    this.vM as unknown as Parameters<typeof saveMedia>[1],
                    file,
                    maxBytes
                );
            },
        },
        reply: {
            value(
                this: QuotedObject,
                text: string,
                chatId?: string,
                options: MessageSendOptions = {}
            ) {
                if (!self.sock?.reply) {
                    return Promise.reject(new Error("Connection not available"));
                }
                return self.sock.reply(chatId || this.chat, text, this.vM, options);
            },
            enumerable: true,
        },
        copy: {
            value(this: QuotedObject) {
                if (!self.sock) throw new Error("Connection not available");
                const M = proto.WebMessageInfo;
                return smsg(
                    self.sock,
                    M.fromObject(
                        M.toObject(this.vM as unknown as proto.WebMessageInfo)
                    ) as unknown as WAMessage
                );
            },
            enumerable: true,
        },
        forward: {
            value(
                this: QuotedObject,
                jid: string,
                force = false,
                options: MessageSendOptions = {}
            ) {
                if (!self.sock?.sendMessage) {
                    return Promise.reject(new Error("Connection not available"));
                }
                return self.sock.sendMessage(jid, { forward: this.vM, force, ...options }, options);
            },
            enumerable: true,
        },
        delete: {
            value(this: QuotedObject) {
                if (!self.sock?.sendMessage) {
                    return Promise.reject(new Error("Connection not available"));
                }
                return self.sock.sendMessage(this.chat, { delete: this.vM.key });
            },
            enumerable: true,
        },
    }) as unknown as QuotedMessage;
};
