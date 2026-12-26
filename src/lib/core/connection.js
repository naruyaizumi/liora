/**
 * @file Plugin manager and connection lifecycle handler
 * @module core/connection
 * @description Simplified plugin system and connection management
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { readdir, stat } from "node:fs/promises";
import { join, relative, normalize } from "node:path";
import { pathToFileURL } from "node:url";
import { DisconnectReason } from "baileys";

export async function getAllPlugins(dir) {
    const results = [];

    try {
        const files = await readdir(dir);

        for (const file of files) {
            const filepath = join(dir, file);

            try {
                const stats = await stat(filepath);

                if (stats.isDirectory()) {
                    const nested = await getAllPlugins(filepath);
                    results.push(...nested);
                } else if (file.endsWith(".js")) {
                    results.push(filepath);
                }
            } catch (e) {
                global.logger?.warn({ file: filepath, error: e.message }, "Plugin path skipped");
            }
        }
    } catch (e) {
        global.logger?.error({ dir, error: e.message }, "Plugin folder unreadable");
    }

    return results;
}

let pluginQueue = Promise.resolve();

const serialized = (task) => {
    const run = pluginQueue.then(task);
    pluginQueue = run.then(
        () => {},
        () => {}
    );
    return run;
};

const cleanupPlugin = async (name, plugin) => {
    if (typeof plugin?.cleanup !== "function") return;
    try {
        await plugin.cleanup();
    } catch (e) {
        global.logger?.warn({ file: name, error: e?.message }, "Plugin cleanup failed");
    }
};

export const loadPlugins = (pluginFolder) => serialized(() => loadAll(pluginFolder));

async function loadAll(pluginFolder) {
    let success = 0,
        failed = 0;

    const oldPlugins = global.plugins || {};
    for (const [name, plugin] of Object.entries(oldPlugins)) {
        await cleanupPlugin(name, plugin);
    }

    global.plugins = {};

    const files = await getAllPlugins(pluginFolder);

    for (const filepath of files) {
        const filename = normalize(relative(pluginFolder, filepath)).replace(/\\/g, "/");

        try {
            const module = await import(`${pathToFileURL(filepath).href}?init=${Date.now()}`);

            if (typeof module.default?.init === "function") {
                await module.default.init();
            } else if (typeof module.init === "function") {
                await module.init();
            }

            global.plugins[filename] = module.default || module;
            success++;
        } catch (e) {
            global.logger?.error({ file: filename, error: e.message }, "Plugin failed to load");
            delete global.plugins[filename];
            failed++;
        }
    }

    global.logger?.info({ success, failed }, "Plugins loaded");

    return { success, failed };
}

export class EventManager {
    constructor() {
        this.eventHandlers = new Map();
        this.isInit = true;
        this.currentHandler = null;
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

        const messageHandler = safe(handler?.handler?.bind(sock) || (() => {}), "Message handler");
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

export const reloadSinglePlugin = (filepath, pluginFolder) =>
    serialized(() => reloadOne(filepath, pluginFolder));

async function reloadOne(filepath, pluginFolder) {
    const filename = normalize(relative(pluginFolder, filepath)).replace(/\\/g, "/");

    try {
        const module = await import(`${pathToFileURL(filepath).href}?reload=${Date.now()}`);

        await cleanupPlugin(filename, global.plugins[filename]);

        if (typeof module.default?.init === "function") {
            await module.default.init();
        } else if (typeof module.init === "function") {
            await module.init();
        }

        global.plugins[filename] = module.default || module;
        return true;
    } catch (e) {
        global.logger?.error({ file: filename, error: e?.message }, "Plugin reload failed");
        return false;
    }
}

export async function reloadAllPlugins(pluginFolder) {
    return loadPlugins(pluginFolder);
}