/**
 * @file Liora bot core entry point and lifecycle manager
 * @module main
 * @description Main initialization file for Liora WhatsApp bot - handles
 * authentication, connection management, plugin loading, and graceful shutdown.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import "./config.js";
import { serialize } from "#core/message.js";
import {
    Browsers,
    fetchLatestBaileysVersion,
    makeCacheableSignalKeyStore,
    useSqliteAuthState,
    proto,
} from "baileys";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inspect } from "node:util";
import {
    loadPlugins,
    EventManager,
    cleanupReconnect,
    reloadAllPlugins,
    reloadSinglePlugin,
} from "#core/connection.js";
import { naruyaizumi } from "#core/socket.js";

const pairNum = global.config.pairingNumber;
const pairCode = global.config.pairingCode;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const AUTH_DB = join(__dirname, "database", "session.db");

let auth = null;
let isDown = false;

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

async function LIORA() {
    await mkdir(dirname(AUTH_DB), { recursive: true });
    
    auth = await useSqliteAuthState({ dbPath: AUTH_DB });
    
    const { state, saveCreds } = auth;
    const baileysLogger = logger();
    
    const { version: v } = await fetchLatestBaileysVersion();
    
    global.logger.info({ version: v.join(".") }, "Baileys version loaded");
    
    const opt = {
        version: v,
        logger: baileysLogger,
        browser: Browsers.macOS("Safari"),
        auth: {
            creds: state.creds,
            keys: makeCacheableSignalKeyStore(state.keys, baileysLogger),
        },
        autoConnect: false,
        connectTimeoutMs: 20_000,
        keepAliveIntervalMs: 30_000,
        defaultQueryTimeoutMs: 60_000,
        retryRequestDelayMs: 250,
        maxMsgRetryCount: 5,
        markOnlineOnConnect: false,
        emitOwnEvents: true,
        syncFullHistory: false,
        shouldSyncHistoryMessage: ({ syncType }) =>
            syncType !== proto.HistorySync.HistorySyncType.FULL,
        
        // Message handling
        getMessage: async (key) => {
            // Todo.
            return undefined;
        },
        shouldIgnoreJid: () => false,
        generateHighQualityLinkPreview: true,
        linkPreviewImageThumbnailWidth: 1024,
        enableAutoSessionRecreation: true,
        enableRecentMessageCache: true,
        transactionOpts: {
            maxCommitRetries: 10,
            delayBetweenTriesMs: 3000,
        },
        fireInitQueries: true,
        appStateMacVerification: {
            patch: false,
            snapshot: false,
        },
    };
    
    global.sock = naruyaizumi(opt);
    global.sock.isInit = false;
    
    if (!state.creds.registered && pairNum) {
        pair(global.sock);
    }
    
    const evt = new EventManager();
    
    const hdl = await import("./handler.js");
    evt.setHandler(hdl);
    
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
    
    try {
        const { startWebhook } = await import("./lib/webhook.js");
        
        const server = startWebhook(() => global.sock);
        
        server.once("listening", () => {
            global.logger.info(
                {
                    host: "127.0.0.1",
                    port: server.address()?.port,
                    destinations: 2,
                },
                "[webhook] listening",
            );
        });
        
        server.on("close", () => {
            global.logger.info("[webhook] server closed");
        });
    } catch (error) {
        global.logger.error(
            {
                error: error.message,
                stack: error.stack,
            },
            "[webhook] failed to start",
        );
    }
}

async function shutdown(sig) {
    if (isDown) return;
    isDown = true;
    
    global.logger.info(`Shutdown (${sig})...`);
    
    try {
        cleanupReconnect();
        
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

process.on("SIGTERM", async () => {
    await shutdown("SIGTERM");
    process.exit(0);
});

process.on("SIGINT", async () => {
    await shutdown("SIGINT");
    process.exit(0);
});

process.on("SIGHUP", async () => {
    if (isDown || !global.reloadAllPlugins) return;
    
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
    
    await shutdown("uncaughtException");
    process.exit(1);
});

process.on("unhandledRejection", async (e) => {
    global.logger.error({ error: e?.message, stack: e?.stack },
        "Unhandled"
    );
    
    await shutdown("unhandledRejection");
    process.exit(1);
});

LIORA().catch(async (e) => {
    global.logger.fatal({ error: e.message, stack: e.stack },
        "Fatal"
    );
    
    await shutdown("fatal");
    process.exit(1);
});