import type {
    CommitActivityPoint,
    GithubFreshness,
    GithubSnapshot,
    GithubSource,
    GithubSyncMode,
} from "./types.js";

export const githubSourceLabels: Record<GithubSource, string> = {
    "github-api": "GitHub API refresh",
    "kv-cache": "Shared KV cache",
    "stale-cache": "Stale cache fallback",
    "static-build": "Static build snapshot",
    unavailable: "Source unavailable",
};

export const githubSyncModeLabels: Record<GithubSyncMode, string> = {
    "webhook+on-request": "Signed webhook + on-request refresh",
    "on-request": "On-request refresh",
    "scheduled-build": "Scheduled build refresh",
    unavailable: "No runtime synchronization",
};

export function displayFreshness(
    snapshot: Pick<GithubSnapshot, "synchronizedAt" | "stale">,
    now = Date.now()
): GithubFreshness {
    if (snapshot.stale) return "stale";
    const age = now - Date.parse(snapshot.synchronizedAt ?? "");
    if (!Number.isFinite(age) || age < -60_000) return "unknown";
    return age > 300_000 ? "stale" : "fresh";
}

export const githubFreshnessLabels: Record<GithubFreshness, string> = {
    stale: "Stale data",
    unknown: "Freshness unknown",
    fresh: "Fresh snapshot",
};

export function githubEndpointAvailable(
    snapshot: Pick<GithubSnapshot, "source" | "errors">,
    key: string
): boolean {
    return (
        snapshot.source !== "unavailable" &&
        !snapshot.errors.some((error) => error.startsWith(`${key}:`))
    );
}

export function formatNumber(value: number | null | undefined): string {
    return typeof value === "number" && Number.isFinite(value)
        ? new Intl.NumberFormat("en", { notation: value >= 10000 ? "compact" : "standard" }).format(
              value
          )
        : "Unavailable";
}

export function formatDate(value: string | null | undefined, includeTime = false): string {
    if (!value || Number.isNaN(Date.parse(value))) return "Date unavailable";
    return new Intl.DateTimeFormat("en", {
        dateStyle: "medium",
        ...(includeTime ? { timeStyle: "short" as const } : {}),
        timeZone: "UTC",
    }).format(new Date(value));
}

export function formatInitials(value: string): string {
    const parts = value.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    const initials =
        parts.length > 1 ? `${parts[0][0]}${parts[parts.length - 1][0]}` : parts[0].slice(0, 2);
    return initials.toUpperCase();
}

export function timestamp(value: string | null | undefined): number {
    return value && !Number.isNaN(Date.parse(value)) ? Date.parse(value) : 0;
}

export function weekLink(snapshot: GithubSnapshot, point: CommitActivityPoint): string {
    const url = new URL(`${snapshot.repository.url}/commits`);
    const start = new Date(point.week);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 7);
    url.searchParams.set("since", start.toISOString());
    url.searchParams.set("until", end.toISOString());
    return url.href;
}
