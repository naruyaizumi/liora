import {
    displayFreshness,
    formatDate,
    formatNumber,
    githubFreshnessLabels,
    githubSourceLabels,
    githubSyncModeLabels,
} from "./format.js";
import type {
    CommitItem,
    GithubFreshness,
    GithubSnapshot,
    GithubSource,
    GithubSyncMode,
    ReleaseItem,
    RepositoryStats,
} from "./types.js";

export interface GithubPulseData {
    version: 1;
    generatedAt: string;
    synchronizedAt: string | null;
    source: GithubSource;
    syncMode: GithubSyncMode;
    stale: boolean;
    freshness: GithubFreshness;
    errors: string[];
    repo: Pick<RepositoryStats, "stars" | "forks" | "defaultBranch"> | null;
    release: Pick<ReleaseItem, "tag" | "name" | "url" | "publishedAt" | "prerelease"> | null;
    commit: Pick<CommitItem, "shortSha" | "message" | "url" | "date" | "authorName"> | null;
    links: Pick<GithubSnapshot["links"], "commits" | "releases">;
}

export function compactGithubSnapshot(snapshot: GithubSnapshot): GithubPulseData {
    const release = snapshot.releases[0];
    const commit = snapshot.latestCommit;
    return {
        version: 1,
        generatedAt: snapshot.generatedAt,
        synchronizedAt: snapshot.synchronizedAt,
        source: snapshot.source,
        syncMode: snapshot.syncMode,
        stale: snapshot.stale,
        freshness: snapshot.freshness,
        errors: snapshot.errors,
        repo: snapshot.repo
            ? {
                  stars: snapshot.repo.stars,
                  forks: snapshot.repo.forks,
                  defaultBranch: snapshot.repo.defaultBranch,
              }
            : null,
        release: release
            ? {
                  tag: release.tag,
                  name: release.name,
                  url: release.url,
                  publishedAt: release.publishedAt,
                  prerelease: release.prerelease,
              }
            : null,
        commit: commit
            ? {
                  shortSha: commit.shortSha,
                  message: commit.message,
                  url: commit.url,
                  date: commit.date,
                  authorName: commit.authorName,
              }
            : null,
        links: { commits: snapshot.links.commits, releases: snapshot.links.releases },
    };
}

function isPulseData(value: unknown): value is GithubPulseData {
    if (!value || typeof value !== "object") return false;
    const candidate = value as Partial<GithubPulseData>;
    return (
        candidate.version === 1 &&
        typeof candidate.generatedAt === "string" &&
        (typeof candidate.synchronizedAt === "string" || candidate.synchronizedAt === null) &&
        typeof candidate.source === "string" &&
        typeof candidate.syncMode === "string" &&
        typeof candidate.stale === "boolean" &&
        typeof candidate.freshness === "string" &&
        Array.isArray(candidate.errors) &&
        (candidate.repo === null || typeof candidate.repo === "object") &&
        (candidate.release === null || typeof candidate.release === "object") &&
        (candidate.commit === null || typeof candidate.commit === "object") &&
        candidate.links !== null &&
        typeof candidate.links === "object"
    );
}

function isAllowedGithubUrl(value: string): string | null {
    try {
        const url = new URL(value);
        return url.protocol === "https:" && url.hostname === "github.com" ? url.href : null;
    } catch {
        return null;
    }
}

function safeGithubUrl(value: string | null | undefined, fallback: string): string {
    const safeDefault = "https://github.com/";
    const safeFallback = isAllowedGithubUrl(fallback) ?? safeDefault;
    if (!value) return safeFallback;
    return isAllowedGithubUrl(value) ?? safeFallback;
}

export function initGithubPulse(root: HTMLElement): () => void {
    const initial = root.querySelector("[data-github-initial]")?.textContent;
    const refreshButton = root.querySelector<HTMLButtonElement>("[data-github-refresh]");
    const refreshStatus = root.querySelector<HTMLElement>("[data-github-refresh-status]");
    if (!initial || !refreshButton) return () => undefined;
    let data: GithubPulseData;
    try {
        const parsed: unknown = JSON.parse(initial);
        if (!isPulseData(parsed)) return () => undefined;
        data = parsed;
    } catch {
        return () => undefined;
    }

    let controller: AbortController | null = null;
    const setText = (selector: string, value: string) => {
        root.querySelectorAll<HTMLElement>(selector).forEach((node) => {
            node.textContent = value;
        });
    };

    const render = () => {
        const freshness = displayFreshness(data);
        root.dataset.source = data.source;
        root.dataset.stale = String(freshness === "stale");
        root.dataset.syncMode = data.syncMode;
        setText("[data-github-source]", githubSourceLabels[data.source]);
        setText("[data-github-sync-mode]", githubSyncModeLabels[data.syncMode]);
        setText("[data-github-freshness]", githubFreshnessLabels[freshness]);
        root.querySelector("[data-github-freshness]")?.classList.toggle(
            "is-stale",
            freshness === "stale"
        );
        setText(
            "[data-github-synchronized]",
            data.synchronizedAt
                ? `Synced ${formatDate(data.synchronizedAt, true)} UTC`
                : "No successful sync timestamp"
        );
        setText("[data-stat='stars']", formatNumber(data.repo?.stars));
        setText("[data-stat='forks']", formatNumber(data.repo?.forks));
        setText("[data-github-branch]", data.repo?.defaultBranch ?? "Unavailable");
        const error = root.querySelector<HTMLElement>("[data-github-error]");
        if (error) {
            error.hidden = data.errors.length === 0;
            error.textContent = data.errors.length
                ? `Source notices: ${data.errors.join(" · ")}`
                : "";
        }
        const releaseLink = root.querySelector<HTMLAnchorElement>("[data-latest-release-link]");
        if (releaseLink) {
            releaseLink.href = safeGithubUrl(data.release?.url, data.links.releases);
            releaseLink.textContent = data.release?.tag ?? "Browse releases";
        }
        setText(
            "[data-latest-release-meta]",
            data.release
                ? `${formatDate(data.release.publishedAt)}${data.release.prerelease ? " · prerelease" : ""}`
                : "Release data unavailable"
        );
        const commitLink = root.querySelector<HTMLAnchorElement>("[data-latest-commit-link]");
        if (commitLink) {
            commitLink.href = safeGithubUrl(data.commit?.url, data.links.commits);
            commitLink.textContent = data.commit?.shortSha ?? "Browse commits";
        }
        setText(
            "[data-latest-commit-meta]",
            data.commit
                ? `${formatDate(data.commit.date, true)} UTC${data.commit.authorName ? ` · ${data.commit.authorName}` : ""}`
                : "No commit data in this snapshot"
        );
    };

    const refresh = async () => {
        if (controller) return;
        controller = new AbortController();
        refreshButton.disabled = true;
        if (refreshStatus) refreshStatus.textContent = "Refreshing repository pulse…";
        try {
            const [response, { isGithubSnapshot }] = await Promise.all([
                fetch("/api/github/activity.json?refresh=1", {
                    headers: { Accept: "application/json" },
                    signal: controller.signal,
                }),
                import("./normalize.js"),
            ]);
            if (!response.ok) throw new Error(`Activity request failed with ${response.status}`);
            const parsed: unknown = await response.json();
            if (!isGithubSnapshot(parsed)) throw new Error("Activity response is invalid");
            data = compactGithubSnapshot(parsed);
            render();
            if (refreshStatus)
                refreshStatus.textContent = `Updated from ${githubSourceLabels[data.source]}.`;
        } catch (cause) {
            if (cause instanceof DOMException && cause.name === "AbortError") return;
            if (refreshStatus)
                refreshStatus.textContent = "Refresh failed; showing the previous snapshot.";
        } finally {
            controller = null;
            refreshButton.disabled = false;
        }
    };

    const destroy = () => {
        controller?.abort();
        controller = null;
    };
    refreshButton.addEventListener("click", () => {
        void refresh();
    });
    window.addEventListener("pagehide", destroy, { once: true });
    render();
    return destroy;
}
