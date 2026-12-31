/**
 * @file Liora bot core entry point and lifecycle manager
 * @module main
 * @description Main initialization file for Liora WhatsApp bot - handles
 * authentication, connection management, plugin loading, and graceful shutdown.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import "./config.ts";
import { serialize } from "#core/message/prototype";
import { fetchLatestBaileysVersion, useSqliteAuthState, DisconnectReason } from "baileys";
import type { BaileysEventMap } from "baileys";
import { mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inspect } from "node:util";
import { loadPlugins, reloadAllPlugins, cleanupPlugins, reloadSinglePlugin } from "#core/plugins";
import { EventManager, cleanupReconnect } from "#core/socket/lifecycle";
import { naruyaizumi } from "#core/socket/client";
import { openStore } from "#core/store/database";
import { socketConfig } from "#core/socket/options";
import { destroyCalls, getCalls } from "#lib/calls";
import type { LioraSocket, MessageStore } from "./types/index.ts";

const pairNum = global.config.pairingNumber;
const pairCode = global.config.pairingCode;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const databaseDir = (() => {
    const current = join(__dirname, "database");
    const legacy = join(__dirname, "..", "..", "..", "src", "database");
    return !existsSync(current) && existsSync(legacy) ? legacy : current;
})();

const AUTH_DB = join(databaseDir, "session.db");
const STORE_DB = join(databaseDir, "store.db");

const EXIT_TERMINAL = 78;
const TERMINAL_CODES = new Set([
    DisconnectReason.loggedOut,
    DisconnectReason.forbidden,
    DisconnectReason.multideviceMismatch,
    DisconnectReason.connectionReplaced,
]);

type AuthResult = Awaited<ReturnType<typeof useSqliteAuthState>>;

let auth: AuthResult | null = null;
let events: EventManager | null = null;
let store: MessageStore | null = null;
let closing: Promise<void> | null = null;
let exitCode: number | null = null;

interface MainLogger {
    level: string;
    fatal: (...args: unknown[]) => void;
    error: (...args: unknown[]) => void;
    warn: (...args: unknown[]) => void;
    info: (...args: unknown[]) => void;
    debug: (...args: unknown[]) => void;
    trace: (...args: unknown[]) => void;
    child: () => MainLogger;
}

const logger = (): MainLogger => {
    const LVL: Record<string, number> = {
        fatal: 60,
        error: 50,
        warn: 40,
        info: 30,
        debug: 20,
        trace: 10,
    };

    const curLvl = LVL[process.env.BAILEYS_LOG_LEVEL?.toLowerCase() || "silent"];
    const should = (lvl: string): boolean => LVL[lvl] >= curLvl;

    const fmt = (val: unknown): string => {
        if (val === null) return "null";
        if (val === undefined) return "undefined";
        if (val instanceof Error) return val.message || val.toString();

        if (typeof val === "object") {
            return inspect(val, {
                colors: false,
                depth: 2,
            });
        }

        return String(val);
    };

    const fmtLog = (lvl: string, ...args: unknown[]): string => {
        const time = new Date().toTimeString().slice(0, 5);
        const lvlName = lvl.toUpperCase();
        const fmtArgs = args.map((arg) => fmt(arg));

        let obj: object | null = null;
        let msg: string;

        if (args.length > 0 && typeof args[0] === "object" && args[0] !== null) {
            obj = args[0];
            msg = fmtArgs.slice(1).join(" ");
        } else {
            msg = fmtArgs.join(" ");
        }

        if (obj && Object.keys(obj).length > 0) {
            const lines = Object.entries(obj)
                .map(([k, v]) => `    ${k}: ${fmt(v)}`)
                .join("\n");

            return `[${time}] ${lvlName}: ${msg}\n${lines}`;
        }

        return `[${time}] ${lvlName}: ${msg}`;
    };

    return {
        level: "silent",

        fatal: (...args: unknown[]) => {
            if (should("fatal")) console.error(fmtLog("fatal", ...args));
        },

        error: (...args: unknown[]) => {
            if (should("error")) console.error(fmtLog("error", ...args));
        },

        warn: (...args: unknown[]) => {
            if (should("warn")) console.warn(fmtLog("warn", ...args));
        },

        info: (...args: unknown[]) => {
            if (should("info")) console.log(fmtLog("info", ...args));
        },

        debug: (...args: unknown[]) => {
            if (should("debug")) console.debug(fmtLog("debug", ...args));
        },

        trace: (...args: unknown[]) => {
            if (should("trace")) console.trace(fmtLog("trace", ...args));
        },

        child: () => logger(),
    };
};

function pair(sock: LioraSocket): void {
    let asked = false;

    const onUpdate = async ({ qr, connection }: BaileysEventMap["connection.update"]) => {
        if (connection === "close") asked = false;
        if (!qr || asked || sock.authState.creds.registered) return;

        asked = true;

        try {
            let code = await sock.requestPairingCode(pairNum, pairCode);
            code = code?.match(/.{1,4}/g)?.join("-") || code;

            global.logger.info(`Pair code: ${code}`);
        } catch (e) {
            global.logger.error({ error: (e as Error).message }, "Pair error");
        }
    };

    sock.ev.on("connection.update", onUpdate);
}

function showQr(sock: LioraSocket): void {
    sock.ev.on("connection.update", async ({ qr }) => {
        if (!qr) return;

        try {
            const { default: qrcode } = await import("qrcode");
            console.log(await qrcode.toString(qr, { type: "terminal", small: true }));
            global.logger.info("Scan this QR in WhatsApp: Linked devices > Link a device");
        } catch (e) {
            global.logger.error({ error: (e as Error).message }, "QR error");
        }
    });
}

async function LIORA(): Promise<void> {
    await mkdir(dirname(AUTH_DB), { recursive: true });

    auth = await useSqliteAuthState({ dbPath: AUTH_DB });

    const { state, saveCreds } = auth;
    const baileysLogger = logger();

    store = openStore(STORE_DB, {
        retentionDays: Number(process.env.STORE_RETENTION_DAYS) || 14,
    });

    const { version: v } = await fetchLatestBaileysVersion();

    global.logger.info({ version: v.join(".") }, "Baileys version loaded");

    const opt = socketConfig({ state, version: v, logger: baileysLogger, store });

    global.sock = naruyaizumi(opt, store);
    global.sock.isInit = false;

    global.sock.ev.on("connection.update", ({ connection, lastDisconnect }) => {
        if (connection !== "close") return;

        const err = lastDisconnect?.error;
        const code = err && "output" in err ? err.output?.statusCode : undefined;
        if (code === undefined || !TERMINAL_CODES.has(code)) return;
        if (lastDisconnect?.initiatedBy === "local" && code !== DisconnectReason.loggedOut) return;

        die("disconnected", EXIT_TERMINAL);
    });

    if (!state.creds.registered) {
        if (pairNum && opt.browser[1] !== "Desktop") pair(global.sock);
        else showQr(global.sock);
    }

    const evt = new EventManager();

    const hdl = await import("./handler.ts");
    evt.setHandler(hdl);

    events = evt;
    global.reloadHandler = await evt.createReloadHandler(saveCreds);

    const plugDir = join(__dirname, "plugins");

    await loadPlugins(plugDir);

    global.pluginFolder = plugDir;

    global.reloadAllPlugins = async () => {
        return reloadAllPlugins(plugDir);
    };

    global.reloadSinglePlugin = async (fp: string) => {
        return reloadSinglePlugin(fp, plugDir);
    };

    await global.reloadHandler();
    serialize();

    await global.sock.connect();

    if (process.env.CALLS_ENABLED === "true") {
        await getCalls(global.sock).catch((e: unknown) => {
            global.logger.error({ error: (e as Error).message }, "Call engine unavailable");
        });
    }

    try {
        const webhookPath = "./lib/webhook.ts";
        const { startWebhook } = await import(webhookPath);
        const server = startWebhook(() => global.sock);

        if (server) {
            server.once("listening", () => global.logger.info("[webhook] listening on port 3000"));
        } else {
            global.logger.warn("[webhook] disabled: GITHUB_WEBHOOK_SECRET is not set");
        }
    } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "ERR_MODULE_NOT_FOUND") {
            global.logger.error({ error: (e as Error).message }, "[webhook] failed to start");
        }
    }
}

function shutdown(sig: string): Promise<void> {
    closing ??= runShutdown(sig);
    return closing;
}

async function die(sig: string, code: number): Promise<void> {
    exitCode ??= code;
    await shutdown(sig);
    process.exit(exitCode);
}

async function within(task: Promise<unknown>, ms: number, label: string): Promise<void> {
    let timer: NodeJS.Timeout | undefined;
    try {
        await Promise.race([
            task,
            new Promise<never>((_, rej) => {
                timer = setTimeout(() => rej(new Error(`${label} timeout`)), ms);
            }),
        ]);
    } catch (e) {
        global.logger.warn({ error: (e as Error).message }, `${label} error`);
    } finally {
        clearTimeout(timer);
    }
}

async function runShutdown(sig: string): Promise<void> {
    global.logger.info(`Shutdown (${sig})...`);

    try {
        cleanupReconnect();

        if (events) await within(events.drain(global.sock), 10000, "Command drain");
        await within(cleanupPlugins(), 5000, "Plugin cleanup");
        await within(destroyCalls(), 10000, "Call shutdown");

        if (global.sock && typeof global.sock.disconnect === "function") {
            try {
                await Promise.race([
                    global.sock.disconnect(),
                    new Promise<never>((_, rej) =>
                        setTimeout(() => rej(new Error("Disconnect timeout")), 5000)
                    ),
                ]);

                global.logger.debug("Socket disconnected");
            } catch (e) {
                global.logger.error({ error: (e as Error).message }, "Socket disconnect error");
            }
        }

        if (store) {
            try {
                store.close();
                store = null;
            } catch (e) {
                global.logger.error({ error: (e as Error).message }, "Store close error");
            }
        }

        if (auth && typeof auth.close === "function") {
            try {
                auth.close();
                auth = null;

                global.logger.debug("Auth closed");
            } catch (e) {
                global.logger.error({ error: (e as Error).message }, "Auth close error");
            }
        }

        global.logger.info("Shutdown ok");
    } catch (e) {
        const err = e as Error;
        global.logger.error({ error: err?.message, stack: err?.stack }, "Shutdown error");
    }
}

process.on("SIGTERM", () => die("SIGTERM", 0));

process.on("SIGINT", () => die("SIGINT", 0));

process.on("SIGHUP", async () => {
    const reload = global.reloadAllPlugins;
    if (closing || !reload) return;

    try {
        await reload();
        global.logger.info("Plugins reloaded");
    } catch (e) {
        const err = e as Error;
        global.logger.error({ error: err?.message, stack: err?.stack }, "Reload failed");
    }
});

process.on("uncaughtException", async (e) => {
    global.logger.error({ error: e.message, stack: e.stack }, "Uncaught");

    await die("uncaughtException", 1);
});

process.on("unhandledRejection", async (e) => {
    const err = e as Error;
    global.logger.error({ error: err?.message, stack: err?.stack }, "Unhandled");

    await die("unhandledRejection", 1);
});

LIORA().catch(async (e) => {
    const err = e as {
        message?: string;
        stack?: string;
        output?: { statusCode?: number };
    } | null;
    global.logger.fatal({ error: err?.message, stack: err?.stack }, "Fatal");

    const statusCode = err?.output?.statusCode;
    await die(
        "fatal",
        statusCode !== undefined && TERMINAL_CODES.has(statusCode) ? EXIT_TERMINAL : 1
    );
});
