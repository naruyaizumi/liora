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
import { createWriteStream } from "node:fs";
import { rm } from "node:fs/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import { posix } from "node:path";
import { pipeline } from "node:stream/promises";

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
]) {
    blocked.addSubnet(net, prefix, "ipv4");
}

for (const [net, prefix] of [
    ["::", 128],
    ["::1", 128],
    ["fc00::", 7],
    ["fe80::", 10],
    ["ff00::", 8],
    ["64:ff9b::", 96],
]) {
    blocked.addSubnet(net, prefix, "ipv6");
}

export const isBlockedAddress = (address) => {
    const family = isIP(address);
    if (!family) return true;
    return blocked.check(address, family === 4 ? "ipv4" : "ipv6");
};

const safeLookup = (hostname, options, callback) => {
    dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
        if (error) return callback(error);
        if (!addresses.length || addresses.some((a) => isBlockedAddress(a.address))) {
            return callback(new Error("URL points to a private address"));
        }
        if (options.all) return callback(null, addresses);
        callback(null, addresses[0].address, addresses[0].family);
    });
};

const fileNameFrom = (headers, url) => {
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

const request = (url, { timeoutMs, allowPrivate, signal }) =>
    new Promise((resolve, reject) => {
        const client = url.protocol === "https:" ? https : http;
        let response;

        const req = client.request(
            url,
            {
                method: "GET",
                agent: false,
                signal,
                lookup: allowPrivate ? undefined : safeLookup,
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

        req.setTimeout(timeoutMs, () =>
            (response ?? req).destroy(new Error("Request timed out"))
        );
        req.on("error", reject);
        req.end();
    });

const receive = async (res, { file, maxBytes }) => {
    let size = 0;

    const limit = async function* (source) {
        for await (const chunk of source) {
            size += chunk.length;
            if (size > maxBytes) throw new Error("File too large");
            yield chunk;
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

    const chunks = [];
    for await (const chunk of limit(res)) chunks.push(chunk);
    return { buffer: Buffer.concat(chunks, size), size };
};

export async function safeFetch(rawUrl, options = {}) {
    const {
        file,
        maxBytes = 25 * 1024 * 1024,
        timeoutMs = 20_000,
        deadlineMs = 0,
        allowPrivate = false,
    } = options;

    let url;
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
