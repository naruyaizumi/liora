/**
 * @file Duplicate, stale, read, typing and auto-delete checks
 * @module core/message/filter
 * @description Duplicate and staleness filtering, read receipts, typing presence
 * and the group auto-delete setting.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import {
    getContentType,
    getMessageAddonKind,
    isJidNewsletter,
    isJidStatusBroadcast,
    normalizeMessageContent,
} from "baileys";

const STALE_APPEND_SEC = 120;
const STALE_NOTIFY_SEC = 600;
const MODERATION_WINDOW_SEC = 3600;
const TYPING_REFRESH_MS = 8000;

const NOT_MODERATED = new Set([
    "protocolMessage",
    "reactionMessage",
    "encReactionMessage",
    "pollUpdateMessage",
    "encEventResponseMessage",
    "pinInChatMessage",
    "keepInChatMessage",
    "secretEncryptedMessage",
]);

const ageOf = (m) =>
    Math.floor(Date.now() / 1000) - (Number(m.messageTimestamp?.toString?.() ?? 0) || 0);

export function isDuplicate(store, m) {
    if (!m.message || m.message.conditionalRevealMessage) return false;
    return !store.state.claim(m.chat, m.id);
}

export const isStale = (m, type) =>
    ageOf(m) > (type === "notify" ? STALE_NOTIFY_SEC : STALE_APPEND_SEC);

export function isReadable(m, { status = false } = {}) {
    if (!m.message || m.key?.fromMe || isJidNewsletter(m.key?.remoteJid)) return false;
    if (isJidStatusBroadcast(m.key?.remoteJid) && !status) return false;
    return !m.message.protocolMessage;
}

export function isModeratable(m) {
    if (!m.message || getMessageAddonKind(m.message)) return false;
    const type = getContentType(normalizeMessageContent(m.message));
    return !!type && !NOT_MODERATED.has(type);
}

export async function moderate(sock, store, m, { user, isAdmin, isOwner, isBotAdmin }) {
    if (!m.isGroup || m.key.fromMe || !user?.id || isAdmin || isOwner || !isBotAdmin) return false;
    if (store.state.getSetting(m.chat, "dl") !== "on") return false;
    if (!isModeratable(m) || ageOf(m) > MODERATION_WINDOW_SEC) return false;

    await sock.sendMessage(m.chat, { delete: m.key });
    return true;
}

export function startTyping(sock, jid, state = "composing") {
    const send = (presence) =>
        sock.sendPresenceUpdate(presence, jid).catch((e) => {
            global.logger?.debug({ error: e.message }, "Presence update failed");
        });

    send(state);
    const timer = setInterval(() => send(state), TYPING_REFRESH_MS);
    timer.unref();

    return () => {
        clearInterval(timer);
        return send("paused");
    };
}
