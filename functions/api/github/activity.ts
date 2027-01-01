import { remapSnapshot } from "../../../apps/website/src/lib/github/normalize.js";
import { isFreshSnapshot, readSnapshotCache } from "../../_lib/cache.js";
import { jsonResponse, methodNotAllowed } from "../../_lib/http.js";
import { refreshGithubCache } from "../../_lib/refresh.js";
import type { GithubSnapshot } from "../../../apps/website/src/lib/github/types.js";

export function createActivityHandler(
    refresh: (env: Env) => Promise<GithubSnapshot> = refreshGithubCache
): PagesFunction<Env> {
    return async (context) => {
        if (context.request.method !== "GET") return methodNotAllowed("GET");
        const url = new URL(context.request.url);
        const forceRefresh = url.searchParams.get("refresh") === "1";
        const cached = await readSnapshotCache(context.env);
        const now = new Date().toISOString();

        if (cached && !forceRefresh && isFreshSnapshot(cached)) {
            return jsonResponse(remapSnapshot(cached, "kv-cache", false, now), 200, {
                "Cache-Control": "public, max-age=60, must-revalidate",
                "CDN-Cache-Control": "public, max-age=60",
                "X-Liora-Cache": "hit",
            });
        }

        try {
            const refreshed = await refresh(context.env);
            const stale = refreshed.source === "stale-cache";
            return jsonResponse(remapSnapshot(refreshed, refreshed.source, stale, now), 200, {
                "Cache-Control": stale
                    ? "public, max-age=0, must-revalidate"
                    : "public, max-age=60, must-revalidate",
                "X-Liora-Cache": stale ? "stale" : "refresh",
                ...(stale ? { "Retry-After": "60" } : {}),
            });
        } catch {
            if (cached) {
                return jsonResponse(remapSnapshot(cached, "stale-cache", true, now), 200, {
                    "Cache-Control": "public, max-age=0, must-revalidate",
                    "X-Liora-Cache": "stale",
                    "Retry-After": "60",
                });
            }
            try {
                const asset = await context.env.ASSETS.fetch(
                    new URL("/data/github-activity.json", context.request.url)
                );
                if (asset.ok) {
                    const headers = new Headers(asset.headers);
                    headers.set("X-Liora-Cache", "static-fallback");
                    headers.set("X-Content-Type-Options", "nosniff");
                    return new Response(asset.body, { status: 200, headers });
                }
            } catch {
                return jsonResponse(
                    { error: "GitHub activity is temporarily unavailable", retryAfter: 60 },
                    503,
                    { "Retry-After": "60" }
                );
            }
            return jsonResponse(
                { error: "GitHub activity is temporarily unavailable", retryAfter: 60 },
                503,
                { "Retry-After": "60" }
            );
        }
    };
}

export const onRequest = createActivityHandler();
