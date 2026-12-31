/**
 * @file Incoming message wrapper
 * @module core/message/wrap
 * @description Serializes WhatsApp message objects, normalizes protocol messages,
 * and adds connection context for enhanced message handling.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { proto } from "baileys";
import type { WAMessage } from "baileys";
import type { LioraSocket, SerializedMessage } from "../../../types/index.ts";

const SYM_PROCESSED = Symbol.for("smsg.processed");

type ProcessedMessage = WAMessage & {
    sock?: LioraSocket;
    chat?: string;
    sender?: string;
    mtype?: string;
    msg?: { key?: proto.IMessageKey } | null;
};

const isProcessed = (m: ProcessedMessage): boolean =>
    (m as unknown as Record<symbol, unknown>)[SYM_PROCESSED] === true;

const markProcessed = (m: ProcessedMessage): void => {
    (m as unknown as Record<symbol, unknown>)[SYM_PROCESSED] = true;
};

export function smsg(sock: LioraSocket, m: WAMessage | null | undefined): SerializedMessage {
    if (!m) return m as unknown as SerializedMessage;
    const msg = m as ProcessedMessage;
    if (isProcessed(msg)) {
        msg.sock = sock;
        return msg as SerializedMessage;
    }

    const M = proto.WebMessageInfo;
    let created = m;
    if (M?.create) {
        created = M.create(m) as WAMessage;
    }
    const out = created as ProcessedMessage;

    out.sock = sock;

    if (!out.message) {
        markProcessed(out);
        return out as SerializedMessage;
    }

    if (out.mtype === "protocolMessage" && out.msg?.key) {
        const key = { ...out.msg.key };

        if (key.remoteJid === "status@broadcast" && out.chat) {
            key.remoteJid = out.chat;
        }

        if ((!key.participant || key.participant === "status_me") && out.sender) {
            key.participant = out.sender;
        }

        const botId = sock.decodeJid?.(sock.user?.lid || "") || "";
        if (botId) {
            const partId = sock.decodeJid?.(key.participant || "") || "";
            key.fromMe = partId === botId;

            if (!key.fromMe && key.remoteJid === botId && out.sender) {
                key.remoteJid = out.sender;
            }
        }

        out.msg.key = key;
    }

    markProcessed(out);
    return out as SerializedMessage;
}
