/**
 * @file Liora bot core entry point and lifecycle manager
 * @module main
 * @description Main initialization file for Liora WhatsApp bot - handles
 * authentication, connection management, plugin loading, and graceful shutdown.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import "./config.js";
import { serialize } from "#core/message/prototype.js";
import {
    fetchLatestBaileysVersion,
    useSqliteAuthState,
    DisconnectReason,
} from "baileys";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inspect } from "node:util";
import {
    loadPlugins,
    reloadAllPlugins,
    cleanupPlugins,
    reloadSinglePlugin,
} from "#core/plugins.js";
import {
    EventManager,
    cleanupReconnect,
} from "#core/socket/lifecycle.js";
import { naruyaizumi } from "#core/socket/client.js";
import { openStore } from "#core/store/database.js";
import { socketConfig } from "#core/socket/options.js";
import { destroyCalls, getCalls } from "#lib/calls.js";

const pairNum = global.config.pairingNumber;
const pairCode = global.config.pairingCode;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const AUTH_DB = join(__dirname, "database", "session.db");
const STORE_DB = join(__dirname, "database", "store.db");

const EXIT_TERMINAL = 78;
const TERMINAL_CODES = new Set([
    DisconnectReason.loggedOut,
    DisconnectReason.forbidden,
    DisconnectReason.multideviceMismatch,
    DisconnectReason.connectionReplaced,
]);

let auth = null;
let events = null;
let store = null;
let closing = null;
let exitCode = null;

const logger = () => {
    const LVL = {
        fatal: 60,
        error: 50,
        warn: 40,
        info: 30,
        debug: 20,
        trace: 10,
    };
    
    const curLvl = LVL[process.env.BAILEYS_LOG_LEVEL?.toLowerCase() || "silent"];
    const should = (lvl) => LVL[lvl] >= curLvl;
    
    const fmt = (val) => {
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
    
    const fmtLog = (lvl, ...args) => {
        const time = new Date().toTimeString().slice(0, 5);
        const lvlName = lvl.toUpperCase();
        const fmtArgs = args.map((arg) => fmt(arg));
        
        let obj = null;
        let msg;
        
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
        
        fatal: (...args) => {
            if (should("fatal")) console.error(fmtLog("fatal", ...args));
        },
        
        error: (...args) => {
            if (should("error")) console.error(fmtLog("error", ...args));
        },
        
        warn: (...args) => {
            if (should("warn")) console.warn(fmtLog("warn", ...args));
        },
        
        info: (...args) => {
            if (should("info")) console.log(fmtLog("info", ...args));
        },
        
        debug: (...args) => {
            if (should("debug")) console.debug(fmtLog("debug", ...args));
        },
        
        trace: (...args) => {
            if (should("trace")) console.trace(fmtLog("trace", ...args));
        },
        
        child: () => logger(),
    };
};

function pair(sock) {
    let asked = false;
    
    const onUpdate = async ({ qr, connection }) => {
        if (connection === "close") asked = false;
        if (!qr || asked || sock.authState.creds.registered) return;
        
        asked = true;
        
        try {
            let code = await sock.requestPairingCode(pairNum, pairCode);
            code = code?.match(/.{1,4}/g)?.join("-") || code;
            
            global.logger.info(`Pair code: ${code}`);
        } catch (e) {
            global.logger.error({ error: e.message }, "Pair error");
        }
    };
    
    sock.ev.on("connection.update", onUpdate);
}

function showQr(sock) {
    sock.ev.on("connection.update", async ({ qr }) => {
        if (!qr) return;
        
        try {
            const { default: qrcode } = await import("qrcode");
            console.log(await qrcode.toString(qr, { type: "terminal", small: true }));
            global.logger.info("Scan this QR in WhatsApp: Linked devices > Link a device");
        } catch (e) {
            global.logger.error({ error: e.message }, "QR error");
        }
    });
}

async function LIORA() {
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
        
        const code = lastDisconnect?.error?.output?.statusCode;
        if (!TERMINAL_CODES.has(code)) return;
        if (lastDisconnect.initiatedBy === "local" && code !== DisconnectReason.loggedOut) return;
        
        die("disconnected", EXIT_TERMINAL);
    });
    
    if (!state.creds.registered) {
        if (pairNum && opt.browser[1] !== "Desktop") pair(global.sock);
        else showQr(global.sock);
    }
    
    const evt = new EventManager();
    
    const hdl = await import("./handler.js");
    evt.setHandler(hdl);
    
    events = evt;
    global.reloadHandler = await evt.createReloadHandler(saveCreds);
    
    const plugDir = join(__dirname, "plugins");
    
    await loadPlugins(plugDir);
    
    global.pluginFolder = plugDir;
    
    global.reloadAllPlugins = async () => {
        return reloadAllPlugins(plugDir);
    };
    
    global.reloadSinglePlugin = async (fp) => {
        return reloadSinglePlugin(fp, plugDir);
    };
    
    await global.reloadHandler();
    serialize();
    
    await global.sock.connect();
    
    if (process.env.CALLS_ENABLED === "true") {
        await getCalls(global.sock).catch((e) => {
            global.logger.error({ error: e.message }, "Call engine unavailable");
        });
    }
    
    try {
        const { startWebhook } = await import("./lib/webhook.js");
        const server = startWebhook(() => global.sock);
        
        if (server) {
            server.once("listening", () => global.logger.info("[webhook] listening on port 3000"));
        } else {
            global.logger.warn("[webhook] disabled: GITHUB_WEBHOOK_SECRET is not set");
        }
    } catch (e) {
        if (e.code !== "ERR_MODULE_NOT_FOUND") {
            global.logger.error({ error: e.message }, "[webhook] failed to start");
        }
    }
}

function shutdown(sig) {
    closing ??= runShutdown(sig);
    return closing;
}

async function die(sig, code) {
    exitCode ??= code;
    await shutdown(sig);
    process.exit(exitCode);
}

async function within(task, ms, label) {
    let timer;
    try {
        await Promise.race([
            task,
            new Promise((_, rej) => {
                timer = setTimeout(() => rej(new Error(`${label} timeout`)), ms);
            }),
        ]);
    } catch (e) {
        global.logger.warn({ error: e.message }, `${label} error`);
    } finally {
        clearTimeout(timer);
    }
}

async function runShutdown(sig) {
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
                    new Promise((_, rej) =>
                        setTimeout(() => rej(new Error("Disconnect timeout")), 5000)
                    ),
                ]);
                
                global.logger.debug("Socket disconnected");
            } catch (e) {
                global.logger.error({ error: e.message }, "Socket disconnect error");
            }
        }
        
        if (store) {
            try {
                store.close();
                store = null;
            } catch (e) {
                global.logger.error({ error: e.message }, "Store close error");
            }
        }
        
        if (auth && typeof auth.close === "function") {
            try {
                auth.close();
                auth = null;
                
                global.logger.debug("Auth closed");
            } catch (e) {
                global.logger.error({ error: e.message }, "Auth close error");
            }
        }
        
        global.logger.info("Shutdown ok");
    } catch (e) {
        global.logger.error({ error: e.message, stack: e.stack },
            "Shutdown error"
        );
    }
}

process.on("SIGTERM", () => die("SIGTERM", 0));

process.on("SIGINT", () => die("SIGINT", 0));

process.on("SIGHUP", async () => {
    if (closing || !global.reloadAllPlugins) return;
    
    try {
        await global.reloadAllPlugins();
        global.logger.info("Plugins reloaded");
    } catch (e) {
        global.logger.error({ error: e.message, stack: e.stack }, "Reload failed");
    }
});

process.on("uncaughtException", async (e) => {
    global.logger.error({ error: e.message, stack: e.stack },
        "Uncaught"
    );
    
    await die("uncaughtException", 1);
});

process.on("unhandledRejection", async (e) => {
    global.logger.error({ error: e?.message, stack: e?.stack },
        "Unhandled"
    );
    
    await die("unhandledRejection", 1);
});

LIORA().catch(async (e) => {
    global.logger.fatal({ error: e.message, stack: e.stack },
        "Fatal"
    );
    
    await die("fatal", TERMINAL_CODES.has(e?.output?.statusCode) ? EXIT_TERMINAL : 1);
});