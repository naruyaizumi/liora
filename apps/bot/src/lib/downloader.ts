/**
 * @file Universal downloader core functions
 * @module lib/downloader
 * @license Apache-2.0
 * @author Naruya Izumi
 */

const TT = /(?<!\S)https?:\/\/(www\.)?(vm\.|vt\.|m\.)?tiktok\.com\/[^\s]+(?=\s|$)/gi;
const IG = /https?:\/\/(www\.)?instagram\.com\/[^\s]+/gi;
const MF = /(?<!\S)https?:\/\/(www\.)?mediafire\.com\/\S+(?=\s|$)/gi;
const PIN =
    /https?:\/\/(www\.)?(pinterest\.(com|fr|de|co\.uk|jp|ru|ca|it|com\.au|com\.mx|com\.br|es|pl)|pin\.it)\/[^\s]+/gi;
const FB = /(?<!\S)https?:\/\/(www\.|m\.|web\.)?facebook\.com\/[^\s]+(?=\s|$)/gi;
const TW = /(?<!\S)https?:\/\/(www\.)?(twitter\.com|x\.com)\/[^\s]+(?=\s|$)/gi;
const VD = /https?:\/\/(www\.)?videy\.co\/[^\s]+/gi;
const TH = /https?:\/\/(www\.)?threads\.(net|com)\/[^\s]+/gi;
const MG = /https?:\/\/mega\.nz\/[^\s]+/gi;
const SC = /(?<!\S)https?:\/\/(www\.|on\.)?soundcloud\.com\/[^\s]+(?=\s|$)/gi;
const SP = /https?:\/\/open\.spotify\.com\/[^\s]+/gi;
const YT = /https?:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)[^\s]+/gi;
const SF = /https?:\/\/sfile\.co\/[^\s]+/gi;

type DownloadType =
    "tt" | "ig" | "pin" | "fb" | "tw" | "vd" | "th" | "mg" | "sc" | "sp" | "yt" | "sf" | "mf";

export interface ExtractedUrl {
    type: DownloadType;
    url: string;
}

/** Extract a supported download URL from text. Returns null when none matches. */
export const ext = (txt: string | null | undefined): ExtractedUrl | null => {
    if (!txt) return null;

    const clean = (m: RegExpMatchArray | null): string => (m?.[0] ?? "").replace(/[.,!?]$/, "");

    let m = txt.match(TT);
    if (m) return { type: "tt", url: clean(m) };

    m = txt.match(IG);
    if (m && !clean(m).includes("/stories/")) return { type: "ig", url: clean(m) };

    m = txt.match(PIN);
    if (m) return { type: "pin", url: clean(m) };

    m = txt.match(FB);
    if (m) {
        const u = clean(m);
        if (!u.includes("/login") && !u.includes("/dialog") && !u.includes("/plugins/")) {
            return { type: "fb", url: u };
        }
    }

    m = txt.match(TW);
    if (m) return { type: "tw", url: clean(m) };

    m = txt.match(VD);
    if (m) return { type: "vd", url: clean(m) };

    m = txt.match(TH);
    if (m) return { type: "th", url: clean(m) };

    m = txt.match(MG);
    if (m) return { type: "mg", url: clean(m) };

    m = txt.match(SC);
    if (m) return { type: "sc", url: clean(m) };

    m = txt.match(SP);
    if (m) return { type: "sp", url: clean(m) };

    m = txt.match(YT);
    if (m) return { type: "yt", url: clean(m) };

    m = txt.match(SF);
    if (m) return { type: "sf", url: clean(m) };

    m = txt.match(MF);
    if (m) return { type: "mf", url: clean(m) };

    return null;
};

const API_TIMEOUT_MS = 30_000;

/** Envelope shared by the third-party download APIs. `result` is untyped external data. */
export interface ApiEnvelope<T = unknown> {
    status?: boolean;
    message?: string;
    result?: T;
}

export const api = async (endpoint: string): Promise<ApiEnvelope> => {
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(API_TIMEOUT_MS) });
    return res.json().catch(() => {
        throw new Error(`API returned ${res.status}`);
    }) as Promise<ApiEnvelope>;
};

interface TikTokResult {
    music_info?: { url: string };
    type?: string;
    data?: unknown;
    alternatives?: { hd: string };
}

/** Download TikTok. */
export const tt = async (
    url: string
): Promise<{ type: "audio" | "image" | "video"; data: unknown }> => {
    const d = (await api(
        `https://api-faa.my.id/faa/tiktok?url=${encodeURIComponent(url)}`
    )) as ApiEnvelope<TikTokResult>;

    if (!d.status || !d.result) throw new Error(d.message || "TikTok API error");
    const result = d.result;

    const r = url.includes("/music/")
        ? { type: "audio" as const, data: result.music_info!.url }
        : result.type === "image"
          ? { type: "image" as const, data: result.data }
          : { type: "video" as const, data: result.alternatives!.hd };

    return { type: r.type, data: r.data };
};

interface IgResult {
    url: string;
    metadata?: { isVideo?: boolean };
}

/** Download Instagram. */
export const ig = async (url: string): Promise<{ urls: string; isVideo: boolean | undefined }> => {
    const d = (await api(
        `https://api-faa.my.id/faa/igdl?url=${encodeURIComponent(url)}`
    )) as ApiEnvelope<IgResult>;

    if (!d.status || !d.result || !d.result.url)
        throw new Error(d.message || "Instagram API error");

    return {
        urls: d.result.url,
        isVideo: d.result.metadata?.isVideo,
    };
};

/** Download Pinterest. Returns the API's media list. */
export const pin = async (url: string): Promise<unknown> => {
    const d = (await api(
        `https://api-faa.my.id/faa/pin-down?url=${encodeURIComponent(url)}`
    )) as ApiEnvelope<{ medias?: unknown }>;

    if (!d.status || !d.result || !d.result.medias)
        throw new Error(d.message || "Pinterest API error");

    return d.result.medias;
};

/** Download Facebook. */
export const fb = async (url: string): Promise<unknown> => {
    const d = (await api(
        `https://api-faa.my.id/faa/fbdownload?url=${encodeURIComponent(url)}`
    )) as ApiEnvelope<{ media?: unknown }>;

    if (!d.status || !d.result || !d.result.media)
        throw new Error(d.message || "Facebook API error");

    return d.result.media;
};

interface TwResult {
    type?: string;
    download_url?: string;
}

/** Download Twitter/X. */
export const tw = async (url: string): Promise<{ type: unknown; data: unknown }> => {
    const d = (await api(
        `https://api.nexray.web.id/downloader/twitter?url=${encodeURIComponent(url)}`
    )) as ApiEnvelope<TwResult>;

    if (!d.status || !d.result) throw new Error(d.message || "Twitter/X API error");

    return { type: d.result.type, data: d.result.download_url };
};

/** Download Videy. */
export const vd = async (url: string): Promise<unknown> => {
    const d = (await api(
        `https://api.nexray.web.id/downloader/videy?url=${encodeURIComponent(url)}`
    )) as ApiEnvelope;

    if (!d.status || !d.result) throw new Error(d.message || "Videy API error");

    return d.result;
};

/** Download MediaFire. */
export const mf = async (url: string): Promise<unknown> => {
    const d = (await api(
        `https://api-faa.my.id/faa/mediafire?url=${encodeURIComponent(url)}`
    )) as ApiEnvelope;

    if (!d.status || !d.result) throw new Error(d.message || "MediaFire API error");

    return d.result;
};

/** Download Threads. */
export const th = async (url: string): Promise<unknown> => {
    const d = (await api(
        `https://api.nexray.web.id/downloader/threads?url=${encodeURIComponent(url)}`
    )) as ApiEnvelope<{ media?: unknown }>;

    if (!d.status || !d.result || !d.result.media)
        throw new Error(d.message || "Threads API error");

    return d.result.media;
};

/** Download Mega. */
export const mg = async (url: string): Promise<unknown> => {
    const d = (await api(
        `https://api.nexray.web.id/downloader/mega?url=${encodeURIComponent(url)}`
    )) as ApiEnvelope;

    if (!d.status || !d.result) throw new Error(d.message || "Mega API error");

    return d.result;
};

interface UrlResult {
    url?: string;
    [key: string]: unknown;
}

/** Download SoundCloud. */
export const sc = async (url: string): Promise<UrlResult> => {
    const d = (await api(
        `https://api.nexray.web.id/downloader/soundcloud?url=${encodeURIComponent(url)}`
    )) as ApiEnvelope<UrlResult>;

    if (!d.status || !d.result || !d.result.url)
        throw new Error(d.message || "SoundCloud API error");

    return d.result;
};

/** Download Spotify. */
export const sp = async (url: string): Promise<UrlResult> => {
    const d = (await api(
        `https://api.nexray.web.id/downloader/spotify?url=${encodeURIComponent(url)}`
    )) as ApiEnvelope<UrlResult>;

    if (!d.status || !d.result || !d.result.url) throw new Error(d.message || "Spotify API error");

    return d.result;
};

/** Download YouTube MP3. */
export const yt = async (url: string): Promise<UrlResult> => {
    const d = (await api(
        `https://api.nexray.web.id/downloader/ytmp3?url=${encodeURIComponent(url)}`
    )) as ApiEnvelope<UrlResult>;

    if (!d.status || !d.result || !d.result.url) throw new Error(d.message || "YouTube API error");

    return d.result;
};

/** Download Sfile. */
export const sf = async (url: string): Promise<UrlResult> => {
    const d = (await api(
        `https://api.nexray.web.id/downloader/sfile?url=${encodeURIComponent(url)}`
    )) as ApiEnvelope<UrlResult>;

    if (!d.status || !d.result || !d.result.url) throw new Error(d.message || "Sfile API error");

    return d.result;
};
