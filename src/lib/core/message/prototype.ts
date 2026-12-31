/**
 * @file Getters and methods added to incoming messages
 * @module core/message/prototype
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { smsg } from "./wrap.ts";
import {
    fastKeys,
    mediaKeyOf,
    getMediaEnvelope,
    isBaileysId,
    isSelf,
    decode,
    download,
    saveMedia,
} from "./shared.ts";
import { messageActions } from "./actions.ts";
import { createQuotedMessage } from "./quoted.ts";
import { findMedia } from "#lib/converter";
import {
    proto,
    getContentType,
    getInteractiveResponse,
    isJidGroup,
    isJidNewsletter,
} from "baileys";
import type { WAMessage } from "baileys";
import type { MessageSendOptions, SerializedMessage } from "../../../types/index.ts";

export function serialize(): void {
    Object.defineProperties(
        proto.WebMessageInfo.prototype,
        messageActions(
            (msg) => (msg as unknown as SerializedMessage).sock,
            (msg) => msg.key
        )
    );

    Object.defineProperties(proto.WebMessageInfo.prototype, {
        sock: {
            value: undefined,
            enumerable: false,
            writable: true,
        },

        id: {
            get(this: SerializedMessage) {
                return this.key?.id || null;
            },
            enumerable: true,
        },

        isBaileys: {
            get(this: SerializedMessage) {
                return isBaileysId(this.id);
            },
            enumerable: true,
        },

        chat: {
            get(this: SerializedMessage) {
                const skdm = this.message?.senderKeyDistributionMessage?.groupId;
                const raw =
                    this.key?.remoteJid || (skdm && skdm !== "status@broadcast" ? skdm : "") || "";
                return decode(this.sock, raw) as string;
            },
            enumerable: true,
        },

        isChannel: {
            get(this: SerializedMessage) {
                return !!isJidNewsletter(this.chat);
            },
            enumerable: true,
        },

        isGroup: {
            get(this: SerializedMessage) {
                return !!isJidGroup(this.chat);
            },
            enumerable: true,
        },

        sender: {
            get(this: SerializedMessage) {
                const myId = this.sock?.user?.id;
                const cand =
                    (this.key?.fromMe && myId) ||
                    this.participant ||
                    this.key?.participant ||
                    this.chat ||
                    "";
                return decode(this.sock, cand) as string;
            },
            enumerable: true,
        },

        fromMe: {
            get(this: SerializedMessage) {
                return !!(this.key?.fromMe || isSelf(this.sock, this.sender));
            },
            enumerable: true,
        },

        mtype: {
            get(this: SerializedMessage) {
                return getContentType(this.message ?? undefined) || "";
            },
            enumerable: true,
        },

        msg: {
            get(this: SerializedMessage) {
                if (!this.message) return null;
                const type = this.mtype;
                return type ? this.message[type as keyof proto.IMessage] : null;
            },
            enumerable: true,
        },

        mediaMessage: {
            get(this: SerializedMessage) {
                if (!this.message) return null;
                return getMediaEnvelope(
                    this.message,
                    this.msg as { url?: string; directPath?: string } | null | undefined
                );
            },
            enumerable: true,
        },

        mediaType: {
            get(this: SerializedMessage) {
                const env = this.mediaMessage;
                return env ? mediaKeyOf(env) : null;
            },
            enumerable: true,
        },

        quoted: {
            get(this: SerializedMessage) {
                const baseMsg = this.msg as proto.IMessage[keyof proto.IMessage] | null;
                const ctx = (baseMsg as { contextInfo?: proto.IContextInfo } | null)?.contextInfo;
                const quotedMsg = ctx?.quotedMessage;

                if (!baseMsg || !ctx || !quotedMsg) return null;

                const type = fastKeys(quotedMsg)[0];
                if (!type) return null;

                return createQuotedMessage(
                    this,
                    ctx,
                    quotedMsg,
                    quotedMsg[type as keyof proto.IMessage],
                    type
                );
            },
            enumerable: true,
        },

        text: {
            get(this: SerializedMessage) {
                const msg = this.msg as
                    | (Record<string, unknown> & {
                          text?: string;
                          caption?: string;
                          contentText?: string;
                          selectedDisplayText?: string;
                          hydratedTemplate?: { hydratedContentText?: string };
                      })
                    | string
                    | null;
                if (!msg) return "";
                if (typeof msg === "string") return msg;
                const primary = msg.text || msg.caption || msg.contentText;
                if (primary) return primary;

                const reply = getInteractiveResponse(this as unknown as WAMessage);
                if (reply?.id) return String(reply.id);

                return (
                    (msg.selectedDisplayText as string | undefined) ||
                    msg.hydratedTemplate?.hydratedContentText ||
                    ""
                );
            },
            enumerable: true,
        },

        mentionedJid: {
            get(this: SerializedMessage) {
                const msg = this.msg as { contextInfo?: proto.IContextInfo } | null;
                const arr = msg?.contextInfo?.mentionedJid;
                return Array.isArray(arr) && arr.length ? arr : [];
            },
            enumerable: true,
        },

        name: {
            get(this: SerializedMessage) {
                const pn = this.pushName;
                if (pn != null && pn !== "") return pn;
                const sender = this.sender;
                if (!sender) return "";
                return this.sock?.getName ? this.sock.getName(sender) : "";
            },
            enumerable: true,
        },

        download: {
            async value(this: SerializedMessage) {
                if (!this.mediaType) return Buffer.alloc(0);
                return download(this.sock, this);
            },
            enumerable: true,
            configurable: true,
        },

        media: {
            get(this: SerializedMessage) {
                return findMedia(this.message);
            },
        },

        saveTo: {
            value(this: SerializedMessage, file: string, maxBytes?: number) {
                return saveMedia(this.sock, this, file, maxBytes);
            },
        },

        reply: {
            value(
                this: SerializedMessage,
                text: string,
                chatId?: string,
                options: MessageSendOptions = {}
            ) {
                if (!this.sock?.reply) {
                    return Promise.reject(new Error("Connection not available"));
                }
                return this.sock.reply(chatId || this.chat, text, this, options);
            },
            enumerable: true,
        },

        copy: {
            value(this: SerializedMessage) {
                if (!this.sock) throw new Error("Connection not available");
                const M = proto.WebMessageInfo;
                return smsg(
                    this.sock,
                    M.fromObject(
                        M.toObject(this as unknown as proto.WebMessageInfo)
                    ) as unknown as WAMessage
                );
            },
            enumerable: true,
        },

        forward: {
            value(
                this: SerializedMessage,
                jid: string,
                force = false,
                options: MessageSendOptions = {}
            ) {
                if (!this.sock?.sendMessage) {
                    return Promise.reject(new Error("Connection not available"));
                }
                return this.sock.sendMessage(jid, { forward: this, force, ...options }, options);
            },
            enumerable: true,
        },

        getQuotedObj: {
            value(this: SerializedMessage) {
                const q = this.quoted as { id?: string; vM?: proto.IMessage } | null;
                if (!q?.id || !this.sock) return null;

                try {
                    return smsg(
                        this.sock,
                        proto.WebMessageInfo.fromObject(
                            q.vM as proto.IWebMessageInfo
                        ) as unknown as WAMessage
                    );
                } catch {
                    return null;
                }
            },
            enumerable: true,
        },

        getQuotedMessage: {
            get(this: SerializedMessage) {
                return this.getQuotedObj;
            },
            enumerable: true,
        },

        delete: {
            value(this: SerializedMessage) {
                if (!this.sock?.sendMessage) {
                    return Promise.reject(new Error("Connection not available"));
                }
                return this.sock.sendMessage(this.chat, { delete: this.key });
            },
            enumerable: true,
        },
    });
}
