import { fetchGithubSnapshot } from "./client.js";
import { emptySnapshot, remapSnapshot } from "./normalize.js";
import type { GithubSnapshot } from "./types.js";

let buildSnapshot: Promise<GithubSnapshot> | null = null;

export function getBuildGithubSnapshot(): Promise<GithubSnapshot> {
    buildSnapshot ??= fetchGithubSnapshot({
        token: process.env.GITHUB_TOKEN || undefined,
        timeoutMs: 2500,
        retries: 0,
        concurrency: 6,
        syncMode: "scheduled-build",
    })
        .then((snapshot) => remapSnapshot(snapshot, "static-build", false, snapshot.generatedAt))
        .catch(() =>
            emptySnapshot(
                {
                    generatedAt: new Date().toISOString(),
                    synchronizedAt: null,
                    source: "unavailable",
                    syncMode: "scheduled-build",
                    stale: true,
                    freshness: "unknown",
                },
                ["GitHub API unavailable during this build; no live values were embedded."]
            )
        );
    return buildSnapshot;
}
