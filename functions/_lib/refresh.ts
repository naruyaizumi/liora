import {
    fetchGithubSnapshot,
    GithubRequestError,
} from "../../apps/website/src/lib/github/client.js";
import { remapSnapshot } from "../../apps/website/src/lib/github/normalize.js";
import type { GithubSnapshot } from "../../apps/website/src/lib/github/types.js";
import { readSnapshotCache, recordRefreshError, writeSnapshotCache } from "./cache.js";

export async function refreshGithubCache(env: Env): Promise<GithubSnapshot> {
    try {
        const snapshot = await fetchGithubSnapshot({
            token: env.GITHUB_TOKEN || undefined,
            timeoutMs: 5000,
            retries: 2,
            concurrency: 4,
            syncMode:
                env.GITHUB_WEBHOOK_SECRET && env.GITHUB_CACHE ? "webhook+on-request" : "on-request",
        });
        await writeSnapshotCache(env, snapshot);
        await recordRefreshError(env, null);
        return snapshot;
    } catch (error) {
        const message =
            error instanceof GithubRequestError ? error.message : "GitHub refresh failed";
        await recordRefreshError(env, message);
        const stale = await readSnapshotCache(env);
        if (stale) {
            return remapSnapshot(
                {
                    ...stale,
                    errors: [...stale.errors, message].slice(-20),
                },
                "stale-cache",
                true,
                new Date().toISOString()
            );
        }
        throw error;
    }
}
