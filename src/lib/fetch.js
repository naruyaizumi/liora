/**
 * @file SSRF-safe HTTP(S) fetch with size and time limits
 * @module lib/safe-fetch
 * @description Downloads a URL into a Buffer while refusing private, loopback and
 * link-local addresses (checked again on every redirect and at connect time),
 * credentials in the URL, non-http(s) schemes, and oversized bodies.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { lookup as dnsLookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";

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

const get = (url, { maxBytes, timeoutMs, allowPrivate }) =>
    new Promise((resolve, reject) => {
        const client = url.protocol === "https:" ? https : http;

        const req = client.request(
            url,
            {
                method: "GET",
                lookup: allowPrivate ? undefined : safeLookup,
                headers: {
                    "User-Agent": "Mozilla/5.0 (compatible; Liora)",
                    Accept: "*/*",
                    "Accept-Encoding": "identity",
                },
            },
            (res) => {
                const status = res.statusCode || 0;

                if (status >= 300 && status < 400 && res.headers.location) {
                    res.resume();
                    return resolve({ redirect: res.headers.location });
                }

                if (status !== 200) {
                    res.resume();
                    return reject(new Error(`HTTP ${status}`));
                }

                const declared = Number(res.headers["content-length"] || 0);
                if (declared > maxBytes) {
                    req.destroy();
                    return reject(new Error("File too large"));
                }

                const chunks = [];
                let size = 0;

                res.on("data", (chunk) => {
                    size += chunk.length;
                    if (size > maxBytes) {
                        req.destroy();
                        return reject(new Error("File too large"));
                    }
                    chunks.push(chunk);
                });

                res.on("end", () =>
                    resolve({
                        buffer: Buffer.concat(chunks),
                        contentType: res.headers["content-type"] || "",
                    })
                );

                res.on("error", reject);
            }
        );

        req.setTimeout(timeoutMs, () => req.destroy(new Error("Request timed out")));
        req.on("error", reject);
        req.end();
    });

export async function safeFetch(rawUrl, options = {}) {
    const { maxBytes = 25 * 1024 * 1024, timeoutMs = 20_000, allowPrivate = false } = options;

    let url;
    try {
        url = new URL(rawUrl);
    } catch {
        throw new Error("Invalid URL");
    }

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

        const res = await get(url, { maxBytes, timeoutMs, allowPrivate });

        if (res.redirect) {
            url = new URL(res.redirect, url);
            continue;
        }

        return res;
    }

    throw new Error("Too many redirects");
}
