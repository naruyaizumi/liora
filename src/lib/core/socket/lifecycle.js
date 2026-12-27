/**
 * @file Handler registration and connection state
 * @module core/socket/lifecycle
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DisconnectReason } from "baileys";

export class EventManager {
    constructor() {
        this.eventHandlers = new Map();
        this.isInit = true;
        this.currentHandler = null;
        this.inflight = new Set();
    }

    async drain(sock) {
        const listener = this.eventHandlers.get("messages.upsert");
        if (listener) sock?.ev?.off("messages.upsert", listener);
        await Promise.allSettled([...this.inflight]);
    }

    clear() {
        this.eventHandlers.clear();
    }

    setHandler(handler) {
        this.currentHandler = handler;
    }

    registerHandlers(sock, handler, saveCreds) {
        const safe = (fn, label) => async (...args) => {
            try {
                await fn(...args);
            } catch (e) {
                global.logger?.error({ error: e?.message, stack: e?.stack }, `${label} error`);
            }
        };

        const handle = safe(handler?.handler?.bind(sock) || (() => {}), "Message handler");
        const messageHandler = (update) => {
            const task = handle(update).finally(() => this.inflight.delete(task));
            this.inflight.add(task);
            return task;
        };
        const connectionHandler = safe(handleDisconnect.bind(sock), "Connection handler");
        const credsHandler = saveCreds?.bind(sock) || (() => {});

        sock.handler = messageHandler;
        sock.connectionUpdate = connectionHandler;
        sock.credsUpdate = credsHandler;

        if (sock?.ev) {
            const handlers = [
                { event: "messages.upsert", handler: messageHandler },
                { event: "connection.update", handler: connectionHandler },
                { event: "creds.update", handler: credsHandler },
            ];

            for (const { event, handler: hdlr } of handlers) {
                if (typeof hdlr === "function") {
                    sock.ev.on(event, hdlr);
                    this.eventHandlers.set(event, hdlr);
                }
            }
        }
    }

    unregisterHandlers(sock) {
        if (!this.isInit && sock?.ev) {
            for (const [event, handler] of this.eventHandlers) {
                sock.ev.off(event, handler);
            }
            this.clear();
        }
    }

    async createReloadHandler(saveCreds) {
        const eventManager = this;
        const handlerPath = join(process.cwd(), "src", "handler.js");

        return async function(restartsock = false) {
            let handler = eventManager.currentHandler;

            try {
                const HandlerModule = await import(`${pathToFileURL(handlerPath).href}?update=${Date.now()}`);
                if (HandlerModule && typeof HandlerModule.handler === "function") {
                    handler = HandlerModule;
                    eventManager.setHandler(handler);
                }
            } catch (e) {
                global.logger?.error(
                    { error: e?.message },
                    "Handler reload failed, keeping the previous one"
                );
            }

            if (!handler) return false;

            eventManager.unregisterHandlers(global.sock);
            eventManager.registerHandlers(global.sock, handler, saveCreds);

            eventManager.isInit = false;

            if (restartsock) {
                await global.sock.disconnect();
                await global.sock.connect();
            }

            return true;
        };
    }
}

export async function handleDisconnect({
    lastDisconnect,
    isNewLogin,
    connection,
    reachoutTimeLock,
}) {
    global.__reconnect ??= { keepAliveTimer: null };

    const statusCode = lastDisconnect?.error?.output?.statusCode;
    const reason = statusCode || 0;

    const startKeepAlive = () => {
        if (global.__reconnect.keepAliveTimer) return;
        global.__reconnect.keepAliveTimer = setInterval(() => {
            global.timestamp.lastTick = Date.now();
        }, 45_000);
    };

    const stopKeepAlive = () => {
        if (global.__reconnect.keepAliveTimer) {
            clearInterval(global.__reconnect.keepAliveTimer);
            global.__reconnect.keepAliveTimer = null;
        }
    };

    if (isNewLogin) global.sock.isInit = true;

    if (reachoutTimeLock?.isActive) {
        global.logger?.warn(
            { until: reachoutTimeLock.timeEnforcementEnds },
            "Account reach-out time lock active, outgoing messages are blocked"
        );
    }

    switch (connection) {
        case "connecting":
            global.logger?.info("Connecting to WhatsApp...");
            break;

        case "open":
            startKeepAlive();
            global.timestamp.connect = new Date();
            global.logger?.info("Connected successfully!");
            break;

        case "close":
            stopKeepAlive();
            global.logger?.warn(
                { reason, by: lastDisconnect?.initiatedBy },
                "Connection closed"
            );
            if (reason === DisconnectReason.loggedOut) {
                global.logger?.error("Session invalid - please re-authenticate");
            } else if (reason === DisconnectReason.connectionReplaced) {
                global.logger?.error("Session opened on another client - not reconnecting");
            } else if (
                reason === DisconnectReason.forbidden ||
                reason === DisconnectReason.multideviceMismatch
            ) {
                global.logger?.error({ reason }, "Connection refused - not reconnecting");
            }
            break;
    }
}

export function cleanupReconnect() {
    if (global.__reconnect?.keepAliveTimer) {
        clearInterval(global.__reconnect.keepAliveTimer);
        global.__reconnect.keepAliveTimer = null;
    }
}
