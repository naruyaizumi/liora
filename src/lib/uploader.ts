/**
 * @file Multi-provider file uploader module
 * @module lib/uploader
 * @description Table-driven uploader with automatic fallback. Providers that failed
 * recently are tried last, and every failure keeps a readable reason.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { fileTypeFromBuffer, fileTypeFromFile } from "file-type";
import type { FileTypeResult } from "file-type";
import { createHash, randomBytes } from "node:crypto";
import { openAsBlob } from "node:fs";

const USER_AGENT = "Liora/11 (+https://github.com/naruyaizumi/liora)";
const TIMEOUT_MS = 45_000;
const COOLDOWN_MS = 5 * 60_000;

type ParseFn = (raw: string) => string | null | undefined;

const textUrl: ParseFn = (raw) => raw;

const jsonUrl =
    (...path: (string | number)[]): ParseFn =>
    (raw) => {
        try {
            const node = path.reduce<unknown>(
                (acc, key) => (acc as Record<string | number, unknown> | null)?.[key],
                JSON.parse(raw) as unknown
            );
            return typeof node === "string" ? node : node == null ? null : String(node);
        } catch {
            return null;
        }
    };

const anabot =
    (key: string): ParseFn =>
    (raw) => {
        try {
            const json = JSON.parse(raw) as {
                success?: boolean;
                data?: { result?: Record<string, unknown> };
            };
            const value = json?.success ? json.data?.result?.[key] : null;
            return typeof value === "string" ? value : value == null ? null : String(value);
        } catch {
            return null;
        }
    };

const tempfileOnline: ParseFn = (raw) => {
    try {
        const json = JSON.parse(raw) as { ok?: boolean; file?: { id?: string } };
        const id = json?.ok ? json.file?.id : null;
        return id ? `https://api.tempfile.online/api/files/${id}/dl` : null;
    } catch {
        return null;
    }
};

const filebinUrl: ParseFn = (raw) => {
    try {
        const json = JSON.parse(raw) as { bin?: { id?: string }; file?: { filename?: string } };
        const bin = json?.bin?.id;
        const name = json?.file?.filename;
        return bin && name ? `https://filebin.net/${bin}/${encodeURIComponent(name)}` : null;
    } catch {
        return null;
    }
};

const tmpfilesDirect: ParseFn = (raw) => {
    const url = jsonUrl("data", "url")(raw)?.replace(/^http:/, "https:");
    if (!url) return null;
    if (url.includes("/dl/")) return url;
    if (url.includes("/file/")) return url.replace("/file/", "/dl/");
    return url.replace("tmpfiles.org/", "tmpfiles.org/dl/");
};

interface RawRequest {
    url: string;
    method: string;
    headers: Record<string, string>;
}

export interface UploadProvider {
    id: number;
    name: string;
    label: string;
    note?: string;
    accepts?: string;
    url?: string;
    field?: string;
    fields?: Record<string, string> | (() => Record<string, string>);
    raw?: (blob: Blob, type: FileTypeResult) => RawRequest | Promise<RawRequest>;
    parse: ParseFn;
    hints?: Record<number, string>;
    fallback?: boolean;
}

export const providers: UploadProvider[] = [
    {
        id: 1,
        name: "Catbox",
        label: "Catbox.moe",
        url: "https://catbox.moe/user/api.php",
        field: "fileToUpload",
        fields: () => ({
            reqtype: "fileupload",
            ...(process.env.CATBOX_USERHASH && { userhash: process.env.CATBOX_USERHASH }),
        }),
        parse: textUrl,
        hints: {
            412: "anonymous uploads are refused from this network, set CATBOX_USERHASH from a free catbox.moe account",
        },
    },
    {
        id: 2,
        name: "Uguu",
        label: "Uguu.me (3h)",
        url: "https://uguu.me/upload",
        field: "files[]",
        parse: jsonUrl("files", 0, "url"),
    },
    {
        id: 3,
        name: "Qu.ax",
        label: "Qu.ax (30d)",
        url: "https://qu.ax/upload.php",
        field: "files[]",
        parse: jsonUrl("files", 0, "url"),
    },
    {
        id: 4,
        name: "Put.icu",
        label: "Put.icu (24h)",
        raw: (_blob, type) => ({
            url: "https://put.icu/upload/",
            method: "PUT",
            headers: { "Content-Type": type.mime, Accept: "application/json" },
        }),
        parse: jsonUrl("direct_url"),
    },
    {
        id: 5,
        name: "Tmpfiles",
        label: "Tmpfiles.org (24h)",
        url: "https://tmpfiles.org/api/v1/upload",
        field: "file",
        parse: tmpfilesDirect,
    },
    {
        id: 6,
        name: "Videy",
        label: "Videy",
        note: "Video only",
        accepts: "video/",
        url: "https://anabot.my.id/api/tools/videy",
        field: "file",
        fields: { apikey: "freeApikey" },
        parse: anabot("link"),
        fallback: false,
    },
    {
        id: 7,
        name: "GoFile",
        label: "GoFile",
        note: "Image only",
        accepts: "image/",
        url: "https://anabot.my.id/api/tools/goFile",
        field: "file",
        fields: { apikey: "freeApikey" },
        parse: anabot("imageUrl"),
        fallback: false,
    },
    {
        id: 8,
        name: "tfLink",
        label: "tfLink (7d)",
        url: "https://tmpfile.link/api/upload",
        field: "file",
        parse: jsonUrl("downloadLinkEncoded"),
    },
    {
        id: 9,
        name: "Tempfile.online",
        label: "Tempfile.online (24h)",
        url: "https://api.tempfile.online/api/upload?expiry=1440",
        field: "file",
        parse: tempfileOnline,
    },
    {
        id: 10,
        name: "Filebin",
        label: "Filebin (7d)",
        raw: async (blob, type) => ({
            url: `https://filebin.net/${randomBytes(8).toString("hex")}/file.${type.ext}`,
            method: "POST",
            headers: {
                "Content-Type": "application/octet-stream",
                "Content-SHA256": await sha256(blob),
            },
        }),
        parse: filebinUrl,
        fallback: false,
    },
    {
        id: 11,
        name: "Tempfile.org",
        label: "Tempfile.org (48h)",
        url: "https://tempfile.org/api/upload/local",
        field: "files",
        fields: { expiryHours: "48" },
        parse: jsonUrl("files", 0, "url"),
        fallback: false,
    },
    {
        id: 12,
        name: "Biohost",
        label: "Biohost (5d)",
        url: "https://biohost.app/api/v1/upload",
        field: "file",
        fields: { expire: "5" },
        parse: jsonUrl("data", "url"),
        fallback: false,
    },
    {
        id: 13,
        name: "Temp.sh",
        label: "Temp.sh (3d)",
        url: "https://temp.sh/upload",
        field: "file",
        parse: textUrl,
        fallback: false,
    },
];

const failedAt = new Map<number, number>();

const healthy = (provider: UploadProvider): boolean =>
    Date.now() - (failedAt.get(provider.id) ?? 0) > COOLDOWN_MS;

const hint = (raw: string): string => {
    if (!raw) return "";
    if (/cloudflare|cf-ray|just a moment|attention required/i.test(raw)) {
        return " (blocked by Cloudflare)";
    }
    if (/^\s*</.test(raw)) return " (HTML error page)";
    return ` (${raw.slice(0, 80).replace(/\s+/g, " ")})`;
};

const describe = (e: unknown): string => {
    const err = e as { name?: string; message?: string; cause?: { code?: string } };
    if (err?.name === "TimeoutError") return `timed out after ${TIMEOUT_MS / 1000}s`;
    if (err?.message === "fetch failed") return `network error (${err.cause?.code || "unknown"})`;
    return err?.message || String(e);
};

const sha256 = async (blob: Blob): Promise<string> => {
    const hash = createHash("sha256");
    for await (const chunk of blob.stream()) hash.update(chunk as Buffer);
    return hash.digest("hex");
};

const UNKNOWN_TYPE: FileTypeResult = { mime: "application/octet-stream", ext: "bin" };

type BlobPartLocal = NonNullable<ConstructorParameters<typeof Blob>[0]>[number];

export type UploadInput = string | ArrayBuffer | Uint8Array;

interface UploadSource {
    blob: Blob;
    type: FileTypeResult;
}

async function toSource(input: UploadInput): Promise<UploadSource> {
    if (typeof input === "string") {
        const type = (await fileTypeFromFile(input)) ?? UNKNOWN_TYPE;
        return { blob: await openAsBlob(input, { type: type.mime }), type };
    }

    if (input instanceof ArrayBuffer || input instanceof Uint8Array) {
        const type = (await fileTypeFromBuffer(input)) ?? UNKNOWN_TYPE;
        return { blob: new Blob([input as BlobPartLocal], { type: type.mime }), type };
    }

    throw new TypeError("Upload input must be a file path, Buffer, Uint8Array or ArrayBuffer");
}

interface BuiltRequest {
    url: string;
    method: string;
    headers: Record<string, string>;
    body: Blob | FormData;
}

async function buildRequest(
    provider: UploadProvider,
    blob: Blob,
    type: FileTypeResult
): Promise<BuiltRequest> {
    const headers: Record<string, string> = { "User-Agent": USER_AGENT };

    if (provider.raw) {
        const { url, method, headers: extra } = await provider.raw(blob, type);
        return { url, method, headers: { ...headers, ...extra }, body: blob };
    }

    const body = new FormData();
    const fields =
        typeof provider.fields === "function" ? provider.fields() : (provider.fields ?? {});
    for (const [key, value] of Object.entries(fields)) body.append(key, value);
    body.append(provider.field as string, blob, `file.${type.ext}`);

    return { url: provider.url as string, method: "POST", headers, body };
}

async function send(provider: UploadProvider, { blob, type }: UploadSource): Promise<string> {
    const { url: endpoint, method, headers, body } = await buildRequest(provider, blob, type);

    const res = await fetch(endpoint, {
        method,
        headers,
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    const raw = (await res.text()).trim();

    if (!res.ok) {
        const extra = provider.hints?.[res.status];
        throw new Error(`HTTP ${res.status}${hint(raw)}${extra ? `: ${extra}` : ""}`);
    }

    const url = provider.parse(raw)?.toString().trim();
    if (!url || !/^https?:\/\//i.test(url)) throw new Error(`Invalid response${hint(raw)}`);

    return url;
}

export async function upload(input: UploadInput, id: number): Promise<string> {
    if (!input) throw new Error("Empty input");

    const source = await toSource(input);
    if (!source.blob.size) throw new Error("Empty input");

    const { type } = source;
    const provider = providers.find((p) => p.id === id);
    if (!provider) throw new Error("Unknown provider");

    if (provider.accepts && !type.mime.startsWith(provider.accepts)) {
        throw new Error(`Need ${provider.note?.replace(" only", "").toLowerCase()}`);
    }

    return send(provider, source);
}

export interface UploadAttempt {
    provider: string;
    status: "success" | "error";
    url?: string;
    error?: string;
}

export interface UploaderResult {
    success: boolean;
    url: string | null;
    provider: string | null;
    attempts: UploadAttempt[];
}

export async function uploader(
    input: UploadInput | null,
    preferred?: number
): Promise<UploaderResult> {
    const attempts: UploadAttempt[] = [];

    const source = input ? await toSource(input) : null;
    if (!source?.blob.size) return { success: false, url: null, provider: null, attempts };

    const { type } = source;

    const eligible = (p: UploadProvider): boolean => !p.accepts || type.mime.startsWith(p.accepts);
    const first = providers.find((p) => p.id === preferred && eligible(p));
    const chain = providers.filter((p) => p.fallback !== false && p !== first && eligible(p));
    const queue = [
        ...(first ? [first] : []),
        ...chain.filter(healthy),
        ...chain.filter((p) => !healthy(p)),
    ];

    for (const provider of queue) {
        try {
            const url = await send(provider, source);
            failedAt.delete(provider.id);
            attempts.push({ provider: provider.name, status: "success", url });
            return { success: true, url, provider: provider.name, attempts };
        } catch (e) {
            failedAt.set(provider.id, Date.now());
            attempts.push({ provider: provider.name, status: "error", error: describe(e) });
        }
    }

    return { success: false, url: null, provider: null, attempts };
}

const single =
    (id: number) =>
    (input: UploadInput): Promise<string> =>
        upload(input, id);

export const uploader1 = single(1);
export const uploader2 = single(2);
export const uploader3 = single(3);
export const uploader4 = single(4);
export const uploader5 = single(5);
export const uploader6 = single(6);
export const uploader7 = single(7);
export const uploader8 = single(8);
export const uploader9 = single(9);
export const uploader10 = single(10);
export const uploader11 = single(11);
export const uploader12 = single(12);
export const uploader13 = single(13);
