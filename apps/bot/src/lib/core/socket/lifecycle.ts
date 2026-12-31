/**
 * @file Handler registration and connection state
 * @module core/socket/lifecycle
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { fileURLToPath, pathToFileURL } from "node:url";
import { DisconnectReason } from "baileys";
import type { LioraSocket } from "../../../types/index.ts";

/** Handler module shape loaded from src/handler.ts. */
export interface HandlerModule {
    handler?: (this: LioraSocket, update: unknown) => Promise<void>;
}

type SaveCreds = (this: LioraSocket) => Promise<void>;

export class EventManager {
    private eventHandlers = new Map<string, (...args: never[]) => unknown>();
    public isInit = true;
    private currentHandler: HandlerModule | null = null;
    private inflight = new Set<Promise<unknown>>();

    constructor() {}

    async drain(sock: LioraSocket | null | undefined): Promise<void> {
        const listener = this.eventHandlers.get("messages.upsert");
        if (listener) sock?.ev?.off("messages.upsert", listener as never);
        await Promise.allSettled([...this.inflight]);
    }

    clear(): void {
        this.eventHandlers.clear();
    }

    setHandler(handler: HandlerModule | null): void {
        this.currentHandler = handler;
    }

    registerHandlers(
        sock: LioraSocket,
        handler: HandlerModule | null,
        saveCreds?: SaveCreds
    ): void {
        const safe =
            <A extends unknown[]>(
                fn: (...args: A) => Promise<void>,
                label: string
            ): ((...args: A) => Promise<void>) =>
            async (...args: A) => {
                try {
                    await fn(...args);
                } catch (e) {
                    const err = e as Error;
                    global.logger?.error(
                        { error: err?.message, stack: err?.stack },
                        `${label} error`
                    );
                }
            };

        const handle = safe(
            (handler?.handler?.bind(sock) as ((update: unknown) => Promise<void>) | undefined) ||
                (async () => {}),
            "Message handler"
        );
        const messageHandler = (update: unknown): Promise<void> => {
            const task = handle(update).finally(() => this.inflight.delete(task));
            this.inflight.add(task);
            return task;
        };
        const connectionHandler = safe(
            handleDisconnect.bind(sock) as (update: unknown) => Promise<void>,
            "Connection handler"
        );
        const credsHandler = (saveCreds?.bind(sock) as SaveCreds | undefined) || (async () => {});

        sock.handler = messageHandler;
        sock.connectionUpdate = connectionHandler;
        sock.credsUpdate = credsHandler;

        if (sock?.ev) {
            const handlers: { event: string; handler: (...args: never[]) => unknown }[] = [
                { event: "messages.upsert", handler: messageHandler as never },
                { event: "connection.update", handler: connectionHandler as never },
                { event: "creds.update", handler: credsHandler as never },
            ];

            for (const { event, handler: hdlr } of handlers) {
                if (typeof hdlr === "function") {
                    sock.ev.on(event as never, hdlr as never);
                    this.eventHandlers.set(event, hdlr);
                }
            }
        }
    }

    unregisterHandlers(sock: LioraSocket): void {
        if (!this.isInit && sock?.ev) {
            for (const [event, handler] of this.eventHandlers) {
                sock.ev.off(event as never, handler as never);
            }
            this.clear();
        }
    }

    async createReloadHandler(
        saveCreds?: SaveCreds
    ): Promise<(restartSock?: boolean) => Promise<boolean>> {
        const handlerPath = fileURLToPath(new URL("../../../handler.ts", import.meta.url));

        return async (restartSock = false): Promise<boolean> => {
            let handler = this.currentHandler;

            try {
                const HandlerModule = (await import(
                    `${pathToFileURL(handlerPath).href}?update=${Date.now()}`
                )) as HandlerModule;
                if (HandlerModule && typeof HandlerModule.handler === "function") {
                    handler = HandlerModule;
                    this.setHandler(handler);
                }
            } catch (e) {
                global.logger?.error(
                    { error: (e as Error)?.message },
                    "Handler reload failed, keeping the previous one"
                );
            }

            if (!handler) return false;

            this.unregisterHandlers(global.sock);
            this.registerHandlers(global.sock, handler, saveCreds);

            this.isInit = false;

            if (restartSock) {
                await global.sock.disconnect();
                await global.sock.connect();
            }

            return true;
        };
    }
}

interface ConnectionUpdate {
    lastDisconnect?: { error?: { output?: { statusCode?: number } }; initiatedBy?: string } | null;
    isNewLogin?: boolean;
    connection?: "connecting" | "open" | "close";
    reachoutTimeLock?: { isActive?: boolean; timeEnforcementEnds?: number };
}

export async function handleDisconnect({
    lastDisconnect,
    isNewLogin,
    connection,
    reachoutTimeLock,
}: ConnectionUpdate): Promise<void> {
    global.__reconnect ??= { keepAliveTimer: null };

    const statusCode = lastDisconnect?.error?.output?.statusCode;
    const reason = statusCode || 0;

    const startKeepAlive = (): void => {
        if (global.__reconnect?.keepAliveTimer) return;
        if (global.__reconnect) {
            global.__reconnect.keepAliveTimer = setInterval(() => {
                global.timestamp.lastTick = Date.now();
            }, 45_000);
        }
    };

    const stopKeepAlive = (): void => {
        if (global.__reconnect?.keepAliveTimer) {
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
            global.logger?.warn({ reason, by: lastDisconnect?.initiatedBy }, "Connection closed");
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

export function cleanupReconnect(): void {
    if (global.__reconnect?.keepAliveTimer) {
        clearInterval(global.__reconnect.keepAliveTimer);
        global.__reconnect.keepAliveTimer = null;
    }
}
