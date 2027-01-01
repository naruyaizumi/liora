import { describe, expect, it } from "bun:test";
import {
    emptySnapshot,
    fetchGithubSnapshot,
    isGithubSnapshot,
    normalizeSnapshot,
} from "../src/lib/github/activity.js";
import type { GithubSnapshotInput, SnapshotOptions } from "../src/lib/github/types.js";
import { displayFreshness, formatInitials } from "../src/lib/github/format.js";
import { compactGithubSnapshot } from "../src/lib/github/pulse.js";

const options: SnapshotOptions = {
    generatedAt: "2027-01-01T12:00:00Z",
    synchronizedAt: "2027-01-01T12:00:00Z",
    source: "github-api",
    syncMode: "on-request",
    stale: false,
    freshness: "fresh",
};

const repo = {
    name: "liora",
    html_url: "https://github.com/naruyaizumi/liora",
    description: "Liora test repository",
    default_branch: "main",
    stargazers_count: 12,
    forks_count: 3,
    watchers_count: 12,
    subscribers_count: 3,
    open_issues_count: 2,
    size: 2048,
    pushed_at: "2027-01-01T11:00:00Z",
    license: { spdx_id: "Apache-2.0" },
    topics: ["automation", "astro"],
};

const commit = {
    sha: "abcdef1234567890",
    html_url: "https://github.com/naruyaizumi/liora/commit/abcdef1234567890",
    commit: {
        message: "feat: test snapshot\n\nBody",
        author: { name: "Test Author", date: "2027-01-01T10:00:00Z" },
    },
    author: { login: "test-author", avatar_url: "https://avatars.githubusercontent.com/u/1?v=4" },
};

const release = {
    tag_name: "v1.2.3",
    name: "Test release",
    html_url: "https://github.com/naruyaizumi/liora/releases/tag/v1.2.3",
    published_at: "2027-01-01T09:00:00Z",
    prerelease: false,
    draft: false,
    assets: [
        {
            name: "liora.zip",
            size: 100,
            download_count: 4,
            browser_download_url:
                "https://github.com/naruyaizumi/liora/releases/download/v1.2.3/liora.zip",
        },
    ],
};

function input(overrides: GithubSnapshotInput = {}): GithubSnapshotInput {
    return {
        repo,
        commits: [commit],
        releases: [release],
        pulls: [],
        issues: [],
        contributors: [],
        branches: [],
        tags: [],
        workflowRuns: { workflow_runs: [] },
        ...overrides,
    };
}

describe("GitHub snapshot normalization", () => {
    it("normalizes verified repository, commit, release, and activity fields", () => {
        const snapshot = normalizeSnapshot(input(), options);
        expect(snapshot.repo?.stars).toBe(12);
        expect(snapshot.repo?.watchers).toBe(3);
        expect(snapshot.repo?.defaultBranch).toBe("main");
        expect(snapshot.latestCommit?.shortSha).toBe("abcdef1");
        expect(snapshot.latestCommit?.message).toContain("feat: test snapshot");
        expect(snapshot.releases[0].tag).toBe("v1.2.3");
        expect(snapshot.releases[0].assets[0].downloads).toBe(4);
        expect(snapshot.commitActivitySource).toBe("bounded-commits");
        expect(snapshot.commitActivity[0].count).toBe(1);
        expect(isGithubSnapshot(snapshot)).toBe(true);
    });

    it("keeps missing numeric values null instead of inventing zeroes", () => {
        const snapshot = normalizeSnapshot(
            input({ repo: { html_url: repo.html_url, stargazers_count: "12" } }),
            options
        );
        expect(snapshot.repo?.stars).toBeNull();
        expect(snapshot.repo?.forks).toBeNull();
        expect(snapshot.repo?.sizeKb).toBeNull();
    });

    it("rejects invalid dates, URLs, and epoch values without throwing", () => {
        const snapshot = normalizeSnapshot(
            input({
                commits: [
                    {
                        ...commit,
                        html_url: "https://example.com/commit",
                        commit: { ...commit.commit, author: { date: "not-a-date" } },
                    },
                ],
                releases: [{ ...release, html_url: "javascript:alert(1)" }],
                commitStats: [{ week: Number.MAX_VALUE, total: 4 }],
            }),
            options
        );
        expect(snapshot.commits).toHaveLength(0);
        expect(snapshot.releases).toHaveLength(0);
        expect(snapshot.commitActivity).toHaveLength(0);
        expect(snapshot.commitActivitySource).toBe("unavailable");
    });

    it("uses GitHub weekly statistics when available", () => {
        const week = Math.floor(Date.parse("2026-12-28T00:00:00Z") / 1000);
        const snapshot = normalizeSnapshot(input({ commitStats: [{ week, total: 7 }] }), options);
        expect(snapshot.commitActivitySource).toBe("github-stats");
        expect(snapshot.commitActivity[0]).toEqual({ week: "2026-12-28T00:00:00.000Z", count: 7 });
    });

    it("returns an explicitly unavailable empty snapshot", () => {
        const snapshot = emptySnapshot(
            {
                ...options,
                synchronizedAt: null,
                source: "unavailable",
                stale: true,
                freshness: "unknown",
            },
            ["offline"]
        );
        expect(snapshot.repo).toBeNull();
        expect(snapshot.latestCommit).toBeNull();
        expect(snapshot.releases).toHaveLength(0);
        expect(snapshot.synchronizedAt).toBeNull();
        expect(snapshot.errors).toEqual(["offline"]);
        expect(isGithubSnapshot(snapshot)).toBe(true);
        expect(isGithubSnapshot({ ...snapshot, version: 2 })).toBe(false);
    });
});

describe("GitHub snapshot client", () => {
    const fetcherFor = (repoResponse: () => Response) => {
        return (async (input: RequestInfo | URL) => {
            const url = String(input);
            if (url === "https://api.github.com/repos/naruyaizumi/liora") return repoResponse();
            if (url.includes("/stats/commit_activity")) return new Response(null, { status: 202 });
            if (url.includes("/actions/runs")) return Response.json({ workflow_runs: [] });
            if (url.includes("/commits?")) return Response.json([commit]);
            if (url.includes("/releases?")) return Response.json([release]);
            return Response.json([]);
        }) as typeof fetch;
    };

    it("assembles a normalized snapshot with rate-limit metadata", async () => {
        const snapshot = await fetchGithubSnapshot({
            fetcher: fetcherFor(() =>
                Response.json(repo, {
                    headers: {
                        "x-ratelimit-limit": "60",
                        "x-ratelimit-remaining": "59",
                        "x-ratelimit-reset": "1783338000",
                    },
                })
            ),
            now: () => new Date("2027-01-01T12:00:00Z"),
            retries: 0,
        });
        expect(snapshot.repo?.name).toBe("liora");
        expect(snapshot.commits).toHaveLength(1);
        expect(snapshot.releases).toHaveLength(1);
        expect(snapshot.rateLimit.remaining).toBe(59);
        expect(snapshot.source).toBe("github-api");
        expect(snapshot.synchronizedAt).toBe("2027-01-01T12:00:00.000Z");
    });

    it("includes rate limits from failed optional endpoints", async () => {
        const baseFetch = fetcherFor(() =>
            Response.json(repo, { headers: { "x-ratelimit-remaining": "1" } })
        );
        const snapshot = await fetchGithubSnapshot({
            fetcher: (async (request: RequestInfo | URL) =>
                String(request).includes("/contributors?")
                    ? Response.json({}, { status: 403, headers: { "x-ratelimit-remaining": "0" } })
                    : baseFetch(request)) as typeof fetch,
            retries: 0,
        });
        expect(snapshot.errors.some((error) => error.startsWith("contributors:"))).toBe(true);
        expect(snapshot.rateLimit.remaining).toBe(0);
    });

    it("retries a transient repository failure with backoff", async () => {
        let attempts = 0;
        const delays: number[] = [];
        const snapshot = await fetchGithubSnapshot({
            fetcher: fetcherFor(() => {
                attempts += 1;
                return attempts === 1
                    ? Response.json({ message: "temporary" }, { status: 500 })
                    : Response.json(repo);
            }),
            retries: 1,
            sleep: async (milliseconds) => {
                delays.push(milliseconds);
            },
        });
        expect(attempts).toBe(2);
        expect(delays.length).toBeGreaterThan(0);
        expect(snapshot.repo?.defaultBranch).toBe("main");
    });

    it("propagates rate-limit failure without retrying forbidden requests", async () => {
        let attempts = 0;
        let sleeps = 0;
        try {
            await fetchGithubSnapshot({
                fetcher: fetcherFor(() => {
                    attempts += 1;
                    return Response.json(
                        { message: "rate limited" },
                        { status: 403, headers: { "x-ratelimit-remaining": "0" } }
                    );
                }),
                retries: 3,
                sleep: async () => {
                    sleeps += 1;
                },
            });
            throw new Error("Expected request to fail");
        } catch (error) {
            expect(error).toMatchObject({ status: 403, name: "GithubRequestError" });
        }
        expect(attempts).toBe(1);
        expect(sleeps).toBe(0);
    });
});

describe("local contributor presentation", () => {
    it("derives initials without requesting a remote avatar", () => {
        expect(formatInitials("Naruya Izumi")).toBe("NI");
        expect(formatInitials("naruyaizumi")).toBe("NA");
        expect(formatInitials("  ")).toBe("?");
    });
});

describe("compact repository pulse", () => {
    it("keeps required display fields without embedding the full activity dataset", () => {
        const snapshot = normalizeSnapshot(input(), options);
        const pulse = compactGithubSnapshot(snapshot);
        expect(pulse.repo?.stars).toBe(12);
        expect(pulse.release?.tag).toBe("v1.2.3");
        expect(pulse.commit?.shortSha).toBe("abcdef1");
        expect(pulse).not.toHaveProperty("commits");
        expect(pulse).not.toHaveProperty("contributors");
        expect(pulse).not.toHaveProperty("workflowRuns");
        expect(JSON.stringify(pulse).length).toBeLessThan(JSON.stringify(snapshot).length);
    });
});

it("ages a successful static snapshot based on its last synchronization", () => {
    const snapshot = normalizeSnapshot(input(), { ...options, source: "static-build" });
    const synced = Date.parse(options.generatedAt);
    expect(displayFreshness(snapshot, synced + 300_000)).toBe("fresh");
    expect(displayFreshness(snapshot, synced + 300_001)).toBe("stale");
    expect(displayFreshness({ ...snapshot, stale: true }, synced)).toBe("stale");
});
