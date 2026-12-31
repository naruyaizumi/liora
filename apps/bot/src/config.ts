/**
 * @file Configuration and initialization module
 * @module config
 * @description Core configuration manager and utility functions
 * for Liora bot with environment-based configuration.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { inspect } from "node:util";
import type { FailureType, LioraConfig, LioraLogger, LogLevel } from "./types/index.ts";

/**
 * Validates and sanitizes URLs for security
 * @requires HTTPS protocol
 */
const sanitizeUrl = (url: string | undefined, fallback?: string): string | undefined => {
    try {
        if (!url) return fallback;
        const parsed = new URL(url);
        if (parsed.protocol !== "https:") return fallback;
        return url;
    } catch {
        return fallback;
    }
};

/** Generates a secure 8-character alphanumeric pairing code. */
const generatePairingCode = (): string => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let code = "";

    for (let i = 0; i < 8; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    return code;
};

/** Parses boolean values from various formats. */
const parseBoolean = (value: unknown, defaultValue: boolean): boolean => {
    if (value === undefined || value === null) return defaultValue;
    if (typeof value === "boolean") return value;

    if (typeof value === "string") {
        const lower = value.toLowerCase();
        if (lower === "true") return true;
        if (lower === "false") return false;
    }

    return defaultValue;
};

const LEVEL_NUMBERS: Record<LogLevel, number> = {
    fatal: 60,
    error: 50,
    warn: 40,
    info: 30,
    debug: 20,
    trace: 10,
};

const COLORS = {
    reset: "\x1b[0m",
    bright: "\x1b[1m",
    red: "\x1b[31m",
    green: "\x1b[32m",
    yellow: "\x1b[33m",
    blue: "\x1b[34m",
    cyan: "\x1b[36m",
    gray: "\x1b[90m",
    magenta: "\x1b[35m",
} as const;

const LEVEL_COLORS: Record<LogLevel, string> = {
    fatal: `${COLORS.bright}${COLORS.red}`,
    error: COLORS.red,
    warn: COLORS.yellow,
    info: COLORS.green,
    debug: COLORS.cyan,
    trace: COLORS.gray,
};

const LEVEL_NAMES: Record<LogLevel, string> = {
    fatal: "FATAL",
    error: "ERROR",
    warn: "WARN",
    info: "INFO",
    debug: "DEBUG",
    trace: "TRACE",
};

const isLogLevel = (level: string): level is LogLevel => level in LEVEL_NUMBERS;

/** Initializes the logging system with configurable levels and formats. */
const initializeLogger = (): LioraLogger => {
    if (globalThis.logger) return globalThis.logger;

    const logLevel = (process.env.LOG_LEVEL || "info").toLowerCase();
    const usePretty = parseBoolean(process.env.LOG_PRETTY, true);

    const currentLevelNumber =
        logLevel === "silent"
            ? 100
            : isLogLevel(logLevel)
              ? LEVEL_NUMBERS[logLevel]
              : LEVEL_NUMBERS.info;

    const formatTime = (): string => new Date().toTimeString().slice(0, 5);

    const formatObject = (obj: Record<string, unknown>, indent = "    "): string => {
        const lines: string[] = [];

        for (const [key, value] of Object.entries(obj)) {
            let formattedValue: string = String(value);

            if (value === null) formattedValue = "null";
            else if (value === undefined) formattedValue = "undefined";
            else if (typeof value === "object") {
                formattedValue = inspect(value, { colors: false, depth: 1 });
            } else if (typeof value === "boolean") {
                formattedValue = value ? "true" : "false";
            } else if (typeof value === "number") {
                formattedValue = value.toString();
            }

            lines.push(`${indent}${COLORS.magenta}${key}${COLORS.reset} : ${formattedValue}`);
        }

        return lines.join("\n");
    };

    const formatPretty = (level: LogLevel, args: unknown[]): string => {
        const timeStr = `${COLORS.gray}[${formatTime()}]${COLORS.reset}`;
        const levelColor = LEVEL_COLORS[level] || COLORS.reset;
        const levelName = LEVEL_NAMES[level] || level.toUpperCase();

        let objectLines = "";
        const strings: string[] = [];
        let object: Record<string, unknown> | null = null;

        for (const arg of args) {
            if (typeof arg === "object" && arg !== null && !(arg instanceof Error)) {
                object = arg as Record<string, unknown>;
            } else {
                strings.push(String(arg));
            }
        }

        const message = strings.join(" ");

        if (object) {
            objectLines = "\n" + formatObject(object);
        }

        return `${timeStr} ${levelColor}${levelName}${COLORS.reset}: ${message}${objectLines}`;
    };

    const formatJson = (level: LogLevel, args: unknown[]): string => {
        let message = "";
        const extraFields: string[] = [];

        for (const arg of args) {
            if (typeof arg === "object" && arg !== null && !(arg instanceof Error)) {
                for (const [key, value] of Object.entries(arg)) {
                    extraFields.push(
                        `"${key}":${typeof value === "string" ? `"${value}"` : String(value)}`
                    );
                }
            } else {
                message += String(arg) + " ";
            }
        }

        const fields = [
            `"level":${LEVEL_NUMBERS[level]}`,
            `"time":${Date.now()}`,
            `"msg":"${message.trim()}"`,
            `"pid":${process.pid}`,
            ...extraFields,
        ];

        return `{${fields.join(",")}}`;
    };

    const log = (level: LogLevel, ...args: unknown[]): void => {
        const levelNumber = LEVEL_NUMBERS[level];

        if (levelNumber === undefined || levelNumber < currentLevelNumber) return;
        if (logLevel === "silent") return;

        const logMessage = usePretty ? formatPretty(level, args) : formatJson(level, args);

        console.log(logMessage);
    };

    const isLevelEnabled = (level: string): boolean => {
        const levelKey = level.toLowerCase();
        if (!isLogLevel(levelKey)) return false;
        const levelNum = LEVEL_NUMBERS[levelKey];
        return levelNum !== undefined && levelNum >= currentLevelNumber;
    };

    const logger: LioraLogger = {
        fatal: (...args) => log("fatal", ...args),
        error: (...args) => log("error", ...args),
        warn: (...args) => log("warn", ...args),
        info: (...args) => log("info", ...args),
        debug: (...args) => log("debug", ...args),
        trace: (...args) => log("trace", ...args),
        child: (bindings = {}) => {
            const childLogger: LioraLogger = {
                fatal: (...args) => log("fatal", bindings, ...args),
                error: (...args) => log("error", bindings, ...args),
                warn: (...args) => log("warn", bindings, ...args),
                info: (...args) => log("info", bindings, ...args),
                debug: (...args) => log("debug", bindings, ...args),
                trace: (...args) => log("trace", bindings, ...args),
                child: (additionalBindings = {}) =>
                    logger.child({ ...bindings, ...additionalBindings }),
                isLevelEnabled,
                level: logLevel,
            };

            return childLogger;
        },
        isLevelEnabled,
        level: logLevel,
    };

    globalThis.logger = logger;
    return logger;
};

// Initialize global logger
const logger = initializeLogger();

/** Initializes bot configuration from environment variables. */
const initializeConfig = (): LioraConfig => {
    const ownersEnv = (process.env.OWNERS || "").trim();
    let owners: string[] = [];

    if (ownersEnv.startsWith("[")) {
        try {
            const parsed: unknown = JSON.parse(ownersEnv);

            if (Array.isArray(parsed)) {
                owners = parsed.map((o) => String(o).trim()).filter(Boolean);
            }
        } catch {
            logger.warn("Invalid OWNERS format, use comma-separated values");
        }
    } else if (ownersEnv.includes(",")) {
        owners = ownersEnv
            .split(",")
            .map((o) => o.trim())
            .filter(Boolean);
    } else {
        owners = [ownersEnv].filter(Boolean);
    }

    const config: LioraConfig = {
        owner: owners,
        pairingNumber: (process.env.PAIRING_NUMBER || "").trim(),
        pairingCode: (process.env.PAIRING_CODE || "").trim().toUpperCase() || generatePairingCode(),
        watermark: process.env.WATERMARK || "Liora",
        author: process.env.AUTHOR || "Naruya Izumi",
        stickpack: process.env.STICKPACK || "Liora",
        stickauth: process.env.STICKAUTH || "© Naruya Izumi",
        thumbnailUrl: sanitizeUrl(process.env.THUMBNAIL_URL),
        self: parseBoolean(process.env.SELF, false),
        autoRead: parseBoolean(process.env.AUTO_READ, true),
        autoReadStatus: parseBoolean(process.env.AUTO_READ_STATUS, false),
        autoTyping: parseBoolean(process.env.AUTO_TYPING, true),
    };

    if (config.pairingCode.length !== 8 || !/^[A-Z0-9]{8}$/.test(config.pairingCode)) {
        logger.warn("Invalid PAIRING_CODE format, generating new one");
        config.pairingCode = generatePairingCode();
    }

    return config;
};

// Set global configuration
global.config = initializeConfig();

// Global timestamp tracking
global.timestamp = { start: new Date() };

// Sends reaction indicators to show loading/processing state
global.loading = async (m, sock, back = false): Promise<void> => {
    if (!sock || !m || !m.chat || !m.key) return;

    try {
        if (back) {
            await sock.sendMessage(m.chat, {
                react: { text: "", key: m.key },
            });
        } else {
            await sock.sendMessage(m.chat, {
                react: { text: "🍥", key: m.key },
            });
        }
    } catch (e) {
        global.logger?.error({ error: (e as Error).message }, "Loading reaction error");
    }
};
const FAILURE_MESSAGES: Record<FailureType, { title: string; body: string }> = {
    owner: {
        title: "[ACCESS DENIED]",
        body: "This command is restricted to the system owner only.\nContact the administrator for permission.",
    },
    group: {
        title: "[ACCESS DENIED]",
        body: "This command can only be executed within a group context.",
    },
    admin: {
        title: "[ACCESS DENIED]",
        body: "You must be a group administrator to perform this action.",
    },
    botAdmin: {
        title: "[ACCESS DENIED]",
        body: "System privileges insufficient.\nGrant admin access to the bot to continue.",
    },
    restrict: {
        title: "[ACCESS BLOCKED]",
        body: "This feature is currently restricted or disabled by configuration.",
    },
    self: {
        title: "[SELF MODE ENABLED]",
        body: "This bot is currently in self mode.\nOnly the owner can use commands.",
    },
};

// Global failure handler for permission errors
global.dfail = async (type, m, sock): Promise<void> => {
    if (!type || !m || !sock || !m.chat) return;

    if (!isFailureType(type)) return;
    const failureConfig = FAILURE_MESSAGES[type];

    const messageText = `\`\`\`\n${failureConfig.title}\n${failureConfig.body}\n\`\`\``;

    try {
        await sock.sendMessage(
            m.chat,
            {
                text: messageText,
                contextInfo: {
                    externalAdReply: {
                        title: "ACCESS CONTROL SYSTEM",
                        body: global.config.watermark,
                        mediaType: 1,
                        thumbnailUrl: global.config.thumbnailUrl,
                        renderLargerThumbnail: true,
                    },
                },
            },
            { quoted: m }
        );
    } catch {
        await sock.sendMessage(m.chat, { text: messageText }, { quoted: m });
    }
};

function isFailureType(type: string): type is FailureType {
    return type in FAILURE_MESSAGES;
}
