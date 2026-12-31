/**
 * @file Single registration point for every Baileys event
 * @module core/socket/events
 * @description Consumes all BaileysEventMap events once through ev.process, applies
 * the core side effects, then forwards them to `sock.events` (an EventEmitter) and
 * to plugins that export `handler.events = { "<event>": async (payload, ctx) => {} }`.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { EventEmitter } from "node:events";
import { isLidUser, isPnUser } from "baileys";
import { resolveOwners } from "#lib/owner";
import { callsLoaded, getIncomingPolicy } from "#lib/calls";
import type { LioraSocket, MessageStore } from "../../../types/index.ts";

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
] as const);

type LioraEvent = (typeof EVENTS)[number];

const MAX_PRESENCE_CHATS = 500;

type EventHandler = (payload: never) => unknown;

const debug = (event: string) => (payload: unknown) =>
    global.logger?.debug({ event, payload }, "Event");

export function bindEngine(sock: LioraSocket, store: MessageStore): EventEmitter {
    const bus = new EventEmitter({ captureRejections: true });
    bus.setMaxListeners(100);
    bus.on("error", (e: Error) =>
        global.logger?.error({ error: e?.message }, "Event listener failed")
    );

    const presence = new Map<string, Record<string, unknown>>();
    const blocked = new Set<string>();

    const purgeRecent = async (chats: string[], id: string): Promise<void> => {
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
            if (other) manager.deleteRecentMessage(sock.decodeJid(other) || other, id);
        }
    };

    store.onRemoved((chats, id) => {
        purgeRecent(chats, id).catch((e: Error) => {
            global.logger?.warn({ id, error: e.message }, "Retry cache purge failed");
        });
    });

    const core: Partial<Record<LioraEvent, EventHandler>> = {
        "connection.update": (({
            connection,
            receivedPendingNotifications,
            passkeyRequired,
        }: {
            connection?: string;
            receivedPendingNotifications?: boolean;
            passkeyRequired?: boolean;
        }) => {
            if (connection === "open") {
                resolveOwners(sock).catch((e: Error) => {
                    global.logger?.warn({ error: e.message }, "Owner lookup failed");
                });
            }
            if (receivedPendingNotifications) {
                global.logger?.info("Offline messages delivered");
            }
            if (passkeyRequired) {
                global.logger?.warn("WhatsApp requires a passkey for this login");
            }
        }) as EventHandler,
        "messaging-history.status": debug("messaging-history.status") as EventHandler,
        "presence.update": (({
            id,
            presences,
        }: {
            id: string;
            presences: Record<string, unknown>;
        }) => {
            const entry = { ...presence.get(id), ...presences };
            presence.delete(id);
            presence.set(id, entry);
            const oldest = presence.keys().next().value as string | undefined;
            if (presence.size > MAX_PRESENCE_CHATS && oldest !== undefined) {
                presence.delete(oldest);
            }
        }) as EventHandler,
        "blocklist.set": (({ blocklist }: { blocklist: string[] }) => {
            blocked.clear();
            for (const jid of blocklist) blocked.add(jid);
        }) as EventHandler,
        "blocklist.update": (({ blocklist, type }: { blocklist: string[]; type: string }) => {
            for (const jid of blocklist) {
                if (type === "add") blocked.add(jid);
                else blocked.delete(jid);
            }
        }) as EventHandler,
        "message-capping.update": ((info: Record<string, unknown>) => {
            sock.messageCap = info;
            global.logger?.warn({ ...info }, "New-chat message quota changed");
        }) as EventHandler,
        call: (async (calls: { status: string; id: string; from: string }[]) => {
            if (callsLoaded() || getIncomingPolicy() !== "reject") return;
            for (const call of calls) {
                if (call.status === "offer") await sock.rejectCall(call.id, call.from);
            }
        }) as EventHandler,
        "group.join-request": (({
            id,
            participant,
            action,
        }: {
            id: string;
            participant: string;
            action: string;
        }) => {
            global.logger?.info({ group: id, participant, action }, "Group join request");
        }) as EventHandler,
        "messages.media-update": ((updates: { key: { id?: string }; error?: Error }[]) => {
            for (const { key, error } of updates) {
                if (error)
                    global.logger?.debug({ id: key.id, error: error.message }, "Re-upload failed");
            }
        }) as EventHandler,
        "chat-assignment.update": debug("chat-assignment.update") as EventHandler,
        "agent.update": debug("agent.update") as EventHandler,
        "newsletter.reaction": debug("newsletter.reaction") as EventHandler,
        "newsletter.view": debug("newsletter.view") as EventHandler,
        "newsletter-participants.update": debug("newsletter-participants.update") as EventHandler,
        "newsletter-settings.update": debug("newsletter-settings.update") as EventHandler,
        "settings.update": debug("settings.update") as EventHandler,
    };

    const toPlugins = async (event: string, payload: unknown): Promise<void> => {
        for (const [name, plugin] of Object.entries(global.plugins || {})) {
            const hook = plugin?.events?.[event];
            if (typeof hook !== "function" || plugin.disabled) continue;
            try {
                await hook(payload, { sock });
            } catch (e) {
                global.logger?.error(
                    { plugin: name, event, error: (e as Error)?.message },
                    "Event hook failed"
                );
            }
        }
    };

    const guard = async (event: string, task: () => unknown): Promise<void> => {
        try {
            await task();
        } catch (e) {
            global.logger?.error({ event, error: (e as Error)?.message }, "Event handling failed");
        }
    };

    sock.ev.process(async (events) => {
        for (const event of EVENTS) {
            if (!(event in events)) continue;
            const payload = events[event as keyof typeof events];
            const handler = core[event];
            if (handler) await guard(event, () => handler(payload as never));
            await guard(event, () => bus.emit(event, payload));
            await toPlugins(event, payload);
        }
    });

    sock.events = bus;
    sock.presenceOf = (jid: string) => presence.get(sock.decodeJid(jid) || jid);
    sock.isBlocked = (jid: string) => blocked.has(sock.decodeJid(jid) || jid);

    return bus;
}
