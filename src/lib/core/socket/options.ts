/**
 * @file Socket options built from the environment
 * @module core/socket/options
 * @description Every SocketConfig option Liora sets. getMessage and
 * cachedGroupMetadata are wired in client.ts, where the socket exists.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { Browsers, isJidNewsletter, makeCacheableSignalKeyStore, proto } from "baileys";
import type { AuthenticationState, UserFacingSocketConfig } from "baileys";
import type { MessageStore } from "../../../types/index.ts";

const BROWSERS = {
    safari: () => Browsers.macOS("Safari"),
    chrome: () => Browsers.macOS("Chrome"),
    macos: () => Browsers.macOS("Desktop"),
    windows: () => Browsers.windows("Desktop"),
};

type BrowserKey = keyof typeof BROWSERS;

type ClientPayloadWithFlag = typeof proto.ClientPayload & { __lioraAndroidPatched?: boolean };

const patchClientPayload = (): void => {
    const payload = proto.ClientPayload as ClientPayloadWithFlag;
    if (payload.__lioraAndroidPatched || typeof payload.encode !== "function") return;

    const encode = payload.encode.bind(payload);
    payload.encode = function (this: unknown, message: EncodeMessage, writer?: EncodeWriter) {
        const msg = message as proto.IClientPayload;
        if (msg && !msg.devicePairingData && msg.username) {
            if (msg.userAgent) {
                msg.userAgent.platform = proto.ClientPayload.UserAgent.Platform.ANDROID;
                msg.userAgent.osVersion = "13";
            }
            if ("webInfo" in msg) delete msg.webInfo;
        }
        return encode(message, writer);
    };
    payload.__lioraAndroidPatched = true;
};

const HOUR_SEC = 3600;
const SCHEDULED_TTL_SEC = 30 * 24 * HOUR_SEC;

export interface SocketConfigOptions {
    state: AuthenticationState;
    version: [number, number, number];
    logger: NonNullable<UserFacingSocketConfig["logger"]>;
    store: MessageStore;
    env?: NodeJS.ProcessEnv;
}

type EncodeFn = typeof proto.ClientPayload.encode;
type EncodeMessage = Parameters<EncodeFn>[0];
type EncodeWriter = Parameters<EncodeFn>[1];

export function socketConfig({
    state,
    version,
    logger,
    store,
    env = process.env,
}: SocketConfigOptions) {
    patchClientPayload();
    const flag = (name: string, fallback: boolean): boolean => {
        if (env[name] === "true") return true;
        if (env[name] === "false") return false;
        return fallback;
    };
    const fullHistory = flag("SYNC_FULL_HISTORY", false);
    const ignoreChannels = flag("IGNORE_NEWSLETTERS", false);

    const browserKey = (env.BROWSER?.toLowerCase() || "safari") as BrowserKey;
    const browserFn = BROWSERS[browserKey] || BROWSERS.safari;

    return {
        version,
        logger: logger,
        auth: {
            creds: state.creds,
            keys: makeCacheableSignalKeyStore(state.keys, logger),
        },
        browser: browserFn(),
        ...(env.COUNTRY_CODE ? { countryCode: env.COUNTRY_CODE.toUpperCase() } : {}),

        autoConnect: false,
        reconnect: true,
        connectTimeoutMs: 20_000,
        keepAliveIntervalMs: 30_000,
        defaultQueryTimeoutMs: 60_000,
        markOnlineOnConnect: flag("MARK_ONLINE", false),

        syncFullHistory: fullHistory,
        shouldSyncHistoryMessage: ({ syncType }: { syncType: proto.HistorySync.HistorySyncType }) =>
            fullHistory || syncType !== proto.HistorySync.HistorySyncType.FULL,
        autoImportGroupHistory: flag("GROUP_HISTORY_IMPORT", false),
        fireInitQueries: true,
        emitOwnEvents: true,
        appStateMacVerification: { patch: false, snapshot: false },

        shouldIgnoreJid: (jid: string) => ignoreChannels && !!isJidNewsletter(jid),

        retryRequestDelayMs: 250,
        maxMsgRetryCount: 5,
        enableAutoSessionRecreation: true,
        enableRecentMessageCache: true,
        recentMessageCache: { maxMessages: 512 },
        msgRetryCounterCache: store.state.cache("msg-retry", HOUR_SEC),
        scheduledMessageCache: store.state.cache("scheduled", SCHEDULED_TTL_SEC),
        transactionOpts: { maxCommitRetries: 10, delayBetweenTriesMs: 3000 },

        generateHighQualityLinkPreview: true,
        linkPreviewImageThumbnailWidth: 1024,
    };
}
