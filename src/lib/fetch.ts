/**
 * @file SSRF-safe HTTP(S) fetch with size and time limits
 * @module lib/safe-fetch
 * @description Downloads a URL into a file or a Buffer while refusing private, loopback and
 * link-local addresses (checked again on every redirect and at connect time),
 * credentials in the URL, non-http(s) schemes, and oversized bodies.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { lookup as dnsLookup } from "node:dns";
import type { LookupAddress } from "node:dns";
import type { LookupFunction } from "node:net";
import { createWriteStream } from "node:fs";
import { rm } from "node:fs/promises";
import http from "node:http";
import type { IncomingMessage } from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import { posix } from "node:path";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";

const MAX_REDIRECTS = 3;

const blocked = new BlockList();

for (const [net, prefix] of [
    ["0.0.0.0", 8],
    ["10.0.0.0", 8],
    ["100.64.0.0", 10],
    ["127.0.0.0", 8],
    ["169.254.0.0", 16],
    ["172.16.0.0", 12],
    ["192.0.0.0", 24],
    ["192.168.0.0", 16],
    ["198.18.0.0", 15],
    ["224.0.0.0", 4],
    ["240.0.0.0", 4],
] as [string, number][]) {
    blocked.addSubnet(net, prefix, "ipv4");
}

for (const [net, prefix] of [
    ["::", 128],
    ["::1", 128],
    ["fc00::", 7],
    ["fe80::", 10],
    ["ff00::", 8],
    ["64:ff9b::", 96],
] as [string, number][]) {
    blocked.addSubnet(net, prefix, "ipv6");
}

export const isBlockedAddress = (address: string): boolean => {
    const family = isIP(address);
    if (!family) return true;
    return blocked.check(address, family === 4 ? "ipv4" : "ipv6");
};

type LookupCallback = (
    err: NodeJS.ErrnoException | null,
    address?: string,
    family?: number
) => void;
type LookupCallbackAll = (err: NodeJS.ErrnoException | null, addresses?: LookupAddress[]) => void;

const safeLookup = (
    hostname: string,
    options: { all?: boolean },
    callback: LookupCallback | LookupCallbackAll
): void => {
    dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
        if (error) return (callback as LookupCallback)(error);
        if (!addresses.length || addresses.some((a) => isBlockedAddress(a.address))) {
            return (callback as LookupCallback)(new Error("URL points to a private address"));
        }
        if (options.all) return (callback as LookupCallbackAll)(null, addresses);
        (callback as LookupCallback)(null, addresses[0].address, addresses[0].family);
    });
};

const fileNameFrom = (headers: http.IncomingHttpHeaders, url: URL): string | null => {
    const disposition = headers["content-disposition"] || "";
    const raw =
        disposition.match(/filename\*\s*=\s*(?:[\w-]+'[^']*')?"?([^";]+)/i)?.[1] ??
        disposition.match(/filename\s*=\s*"?([^";]+)"?/i)?.[1] ??
        posix.basename(url.pathname);

    if (!raw) return null;

    try {
        return decodeURIComponent(raw).replace(/[\\/:*?"<>|]/g, "_");
    } catch {
        return raw.replace(/[\\/:*?"<>|]/g, "_");
    }
};

interface RequestOptions {
    timeoutMs: number;
    allowPrivate: boolean;
    signal?: AbortSignal;
}

const request = (
    url: URL,
    { timeoutMs, allowPrivate, signal }: RequestOptions
): Promise<IncomingMessage> =>
    new Promise((resolve, reject) => {
        const client = url.protocol === "https:" ? https : http;
        let response: IncomingMessage | undefined;

        const req = client.request(
            url,
            {
                method: "GET",
                agent: false,
                signal,
                lookup: allowPrivate ? undefined : (safeLookup as LookupFunction),
                headers: {
                    "User-Agent": "Mozilla/5.0 (compatible; Liora)",
                    Accept: "*/*",
                    "Accept-Encoding": "identity",
                },
            },
            (res) => {
                response = res;
                res.on("error", () => {});
                resolve(res);
            }
        );

        req.setTimeout(timeoutMs, () => (response ?? req).destroy(new Error("Request timed out")));
        req.on("error", reject);
        req.end();
    });

interface ReceiveOptions {
    file?: string;
    maxBytes: number;
}

type ReceiveResult =
    { file: string; size: number; buffer?: never } | { buffer: Buffer; size: number; file?: never };

const receive = async (
    res: IncomingMessage,
    { file, maxBytes }: ReceiveOptions
): Promise<ReceiveResult> => {
    let size = 0;

    const limit = async function* (source: Readable | IncomingMessage) {
        for await (const chunk of source) {
            const buf = chunk as Buffer;
            size += buf.length;
            if (size > maxBytes) throw new Error("File too large");
            yield buf;
        }
    };

    if (file) {
        try {
            await pipeline(res, limit, createWriteStream(file));
        } catch (error) {
            await rm(file, { force: true });
            throw error;
        }
        return { file, size };
    }

    const chunks: Buffer[] = [];
    for await (const chunk of limit(res)) chunks.push(chunk);
    return { buffer: Buffer.concat(chunks, size), size };
};

export interface SafeFetchOptions {
    file?: string;
    maxBytes?: number;
    timeoutMs?: number;
    deadlineMs?: number;
    allowPrivate?: boolean;
}

export interface SafeFetchResult {
    file?: string;
    buffer?: Buffer;
    size: number;
    contentType: string;
    headers: http.IncomingHttpHeaders;
    url: string;
    fileName: string | null;
}

export async function safeFetch(
    rawUrl: string,
    options: SafeFetchOptions = {}
): Promise<SafeFetchResult> {
    const {
        file,
        maxBytes = 25 * 1024 * 1024,
        timeoutMs = 20_000,
        deadlineMs = 0,
        allowPrivate = false,
    } = options;

    let url: URL;
    try {
        url = new URL(rawUrl);
    } catch {
        throw new Error("Invalid URL");
    }

    const signal = deadlineMs ? AbortSignal.timeout(deadlineMs) : undefined;

    try {
        for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
            if (url.protocol !== "http:" && url.protocol !== "https:") {
                throw new Error("Only http(s) URLs are allowed");
            }

            if (url.username || url.password) {
                throw new Error("URLs with credentials are not allowed");
            }

            const host = url.hostname.replace(/^\[|\]$/g, "");
            if (!allowPrivate && isIP(host) && isBlockedAddress(host)) {
                throw new Error("URL points to a private address");
            }

            const res = await request(url, { timeoutMs, allowPrivate, signal });
            const status = res.statusCode || 0;

            try {
                if (status >= 300 && status < 400 && res.headers.location) {
                    url = new URL(res.headers.location, url);
                    continue;
                }

                if (status !== 200) throw new Error(`HTTP ${status}`);

                if (Number(res.headers["content-length"] || 0) > maxBytes) {
                    throw new Error("File too large");
                }

                return {
                    ...(await receive(res, { file, maxBytes })),
                    contentType: res.headers["content-type"] || "",
                    headers: res.headers,
                    url: url.href,
                    fileName: fileNameFrom(res.headers, url),
                };
            } finally {
                res.destroy();
            }
        }

        throw new Error("Too many redirects");
    } catch (error) {
        if (signal?.aborted) throw new Error("Download timed out", { cause: error });
        throw error;
    }
}
