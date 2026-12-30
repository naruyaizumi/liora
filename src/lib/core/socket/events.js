/**
 * @file Single registration point for every Baileys event
 * @module core/socket/events
 * @description Consumes all BaileysEventMap events once through ev.process, applies
 * the core side effects, then forwards them to `sock.events` (an EventEmitter) and
 * to plugins that export `handler.events = { "<event>": async (payload, ctx) => {} }`.
 * Persistence is handled separately by the store.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { EventEmitter } from "node:events";
import { isLidUser, isPnUser } from "baileys";
import { resolveOwners } from "#lib/owner.js";
import { callsLoaded, getIncomingPolicy } from "#lib/calls.js";

export const EVENTS = Object.freeze([
    "connection.update",
    "creds.update",
    "lid-mapping.update",
    "messaging-history.set",
    "messaging-history.status",
    "contacts.upsert",
    "contacts.update",
    "chats.upsert",
    "chats.update",
    "chats.delete",
    "chats.lock",
    "groups.upsert",
    "groups.update",
    "group-participants.update",
    "group.join-request",
    "group.member-tag.update",
    "messages.upsert",
    "messages.update",
    "messages.delete",
    "messages.reaction",
    "messages.media-update",
    "message-receipt.update",
    "presence.update",
    "blocklist.set",
    "blocklist.update",
    "call",
    "labels.edit",
    "labels.association",
    "chat-assignment.update",
    "agent.update",
    "newsletter.reaction",
    "newsletter.view",
    "newsletter-participants.update",
    "newsletter-settings.update",
    "message-capping.update",
    "settings.update",
    "labels.reorder",
    "labels.sublist",
    "chat-notes.update",
    "quick-replies.update",
    "stickers.favorite",
    "stickers.remove-recent",
    "call-log.sync",
    "messaging-history.error",
    "contacts.number-change",
    "contacts.lid-change",
    "contacts.sync-request",
    "messages.distribution-mismatch",
    "groups.delete",
    "community.groups.update",
    "community-participants.update",
    "group.invite-revoked",
    "group.admin-report",
    "groups.dirty",
    "community.owner.update",
    "group.membership-request",
    "chat-theme.update",
    "account.notice",
    "event.notification",
    "chats.lock-settings",
    "chats.clear",
    "favorites.update",
    "status-mute.update",
]);

const MAX_PRESENCE_CHATS = 500;

const debug = (event) => (payload) => global.logger?.debug({ event, payload }, "Event");

export function bindEngine(sock, store) {
    const bus = new EventEmitter({ captureRejections: true });
    bus.setMaxListeners(100);
    bus.on("error", (e) => global.logger?.error({ error: e?.message }, "Event listener failed"));

    const presence = new Map();
    const blocked = new Set();

    const purgeRecent = async (chats, id) => {
        const manager = sock.messageRetryManager;
        if (!manager) return;
        const mapping = sock.signalRepository?.lidMapping;

        for (const chat of chats) {
            manager.deleteRecentMessage(chat, id);
            const other = isLidUser(chat)
                ? await mapping?.getPNForLID(chat)
                : isPnUser(chat)
                  ? await mapping?.getLIDForPN(chat)
                  : null;
            if (other) manager.deleteRecentMessage(sock.decodeJid(other), id);
        }
    };

    store.onRemoved((chats, id) => {
        purgeRecent(chats, id).catch((e) => {
            global.logger?.warn({ id, error: e.message }, "Retry cache purge failed");
        });
    });

    const core = {
        "connection.update": ({ connection, receivedPendingNotifications, passkeyRequired }) => {
            if (connection === "open") {
                resolveOwners(sock).catch((e) => {
                    global.logger?.warn({ error: e.message }, "Owner lookup failed");
                });
            }
            if (receivedPendingNotifications) {
                global.logger?.info("Offline messages delivered");
            }
            if (passkeyRequired) {
                global.logger?.warn("WhatsApp requires a passkey for this login");
            }
        },
        "messaging-history.status": debug("messaging-history.status"),
        "presence.update": ({ id, presences }) => {
            const entry = { ...presence.get(id), ...presences };
            presence.delete(id);
            presence.set(id, entry);
            if (presence.size > MAX_PRESENCE_CHATS) presence.delete(presence.keys().next().value);
        },
        "blocklist.set": ({ blocklist }) => {
            blocked.clear();
            for (const jid of blocklist) blocked.add(jid);
        },
        "blocklist.update": ({ blocklist, type }) => {
            for (const jid of blocklist) blocked[type === "add" ? "add" : "delete"](jid);
        },
        "message-capping.update": (info) => {
            sock.messageCap = info;
            global.logger?.warn({ ...info }, "New-chat message quota changed");
        },
        call: async (calls) => {
            if (callsLoaded() || getIncomingPolicy() !== "reject") return;
            for (const call of calls) {
                if (call.status === "offer") await sock.rejectCall(call.id, call.from);
            }
        },
        "group.join-request": ({ id, participant, action }) => {
            global.logger?.info({ group: id, participant, action }, "Group join request");
        },
        "messages.media-update": (updates) => {
            for (const { key, error } of updates) {
                if (error) global.logger?.debug({ id: key.id, error: error.message }, "Re-upload failed");
            }
        },
        "chat-assignment.update": debug("chat-assignment.update"),
        "agent.update": debug("agent.update"),
        "newsletter.reaction": debug("newsletter.reaction"),
        "newsletter.view": debug("newsletter.view"),
        "newsletter-participants.update": debug("newsletter-participants.update"),
        "newsletter-settings.update": debug("newsletter-settings.update"),
        "settings.update": debug("settings.update"),
    };

    const toPlugins = async (event, payload) => {
        for (const [name, plugin] of Object.entries(global.plugins || {})) {
            const hook = plugin?.events?.[event];
            if (typeof hook !== "function" || plugin.disabled) continue;
            try {
                await hook(payload, { sock });
            } catch (e) {
                global.logger?.error({ plugin: name, event, error: e?.message }, "Event hook failed");
            }
        }
    };

    const guard = async (event, task) => {
        try {
            await task();
        } catch (e) {
            global.logger?.error({ event, error: e?.message }, "Event handling failed");
        }
    };

    sock.ev.process(async (events) => {
        for (const event of EVENTS) {
            if (!(event in events)) continue;
            const payload = events[event];
            if (core[event]) await guard(event, () => core[event](payload));
            await guard(event, () => bus.emit(event, payload));
            await toPlugins(event, payload);
        }
    });

    sock.events = bus;
    sock.presenceOf = (jid) => presence.get(sock.decodeJid(jid));
    sock.isBlocked = (jid) => blocked.has(sock.decodeJid(jid));

    return bus;
}
