/**
 * @file Socket options built from the environment
 * @module core/socket/options
 * @description Every SocketConfig option Liora sets. getMessage and
 * cachedGroupMetadata are wired in socket.js, where the socket exists.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { Browsers, isJidNewsletter, makeCacheableSignalKeyStore, proto } from "baileys";

const BROWSERS = {
    safari: () => Browsers.macOS("Safari"),
    chrome: () => Browsers.macOS("Chrome"),
    macos: () => Browsers.macOS("Desktop"),
    windows: () => Browsers.windows("Desktop"),
};

const patchClientPayload = () => {
    const payload = proto.ClientPayload;
    if (payload.__lioraAndroidPatched || typeof payload.encode !== "function") return;

    const encode = payload.encode.bind(payload);
    payload.encode = function (message, writer) {
        if (message && !message.devicePairingData && message.username) {
            if (message.userAgent) {
                message.userAgent.platform = proto.ClientPayload.UserAgent.Platform.ANDROID;
                message.userAgent.osVersion = message.userAgent.osVersion || "13";
            }
            if ("webInfo" in message) delete message.webInfo;
        }
        return encode.call(this, message, writer);
    };
    payload.__lioraAndroidPatched = true;
};

const HOUR_SEC = 3600;
const SCHEDULED_TTL_SEC = 30 * 24 * HOUR_SEC;

export function socketConfig({ state, version, logger, store, env = process.env }) {
    patchClientPayload();
    const flag = (name, fallback) => {
        if (env[name] === "true") return true;
        if (env[name] === "false") return false;
        return fallback;
    };
    const fullHistory = flag("SYNC_FULL_HISTORY", false);
    const ignoreChannels = flag("IGNORE_NEWSLETTERS", false);

    return {
        version,
        logger,
        auth: {
            creds: state.creds,
            keys: makeCacheableSignalKeyStore(state.keys, logger),
        },
        browser: (BROWSERS[env.BROWSER?.toLowerCase()] || BROWSERS.safari)(),
        ...(env.COUNTRY_CODE ? { countryCode: env.COUNTRY_CODE.toUpperCase() } : {}),

        autoConnect: false,
        reconnect: true,
        connectTimeoutMs: 20_000,
        keepAliveIntervalMs: 30_000,
        defaultQueryTimeoutMs: 60_000,
        markOnlineOnConnect: flag("MARK_ONLINE", false),

        syncFullHistory: fullHistory,
        shouldSyncHistoryMessage: ({ syncType }) =>
            fullHistory || syncType !== proto.HistorySync.HistorySyncType.FULL,
        autoImportGroupHistory: flag("GROUP_HISTORY_IMPORT", false),
        fireInitQueries: true,
        emitOwnEvents: true,
        appStateMacVerification: { patch: false, snapshot: false },

        shouldIgnoreJid: (jid) => ignoreChannels && !!isJidNewsletter(jid),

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
