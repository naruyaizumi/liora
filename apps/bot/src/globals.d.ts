/**
 * Global variable declarations for Liora.
 * The app attaches singletons to `globalThis` during bootstrap (config.ts, main.ts).
 */

import type {
    AppTimestamp,
    DfailFunction,
    LioraConfig,
    LioraLogger,
    LioraSocket,
    LoadingFunction,
    PluginRegistry,
    ReconnectState,
} from "./types/index.ts";

declare global {
    var config: LioraConfig;
    var logger: LioraLogger;
    var sock: LioraSocket;
    var plugins: PluginRegistry;
    var loading: LoadingFunction;
    var timestamp: AppTimestamp;
    var dfail: DfailFunction;
    var __reconnect: ReconnectState | null;
    var reloadHandler: ((restartSock?: boolean) => Promise<boolean>) | undefined;
    var reloadAllPlugins: (() => Promise<unknown>) | undefined;
    var reloadSinglePlugin: ((path: string) => Promise<unknown>) | undefined;
    var pluginFolder: string;
}

export {};
