import { githubRepository } from "./types.js";
import type {
    BranchItem,
    CommitActivityPoint,
    CommitItem,
    ContributorItem,
    GithubRateLimit,
    GithubSnapshot,
    GithubSnapshotInput,
    IssueItem,
    PullRequestItem,
    ReleaseItem,
    RepositoryStats,
    SnapshotOptions,
    TagItem,
    TrafficStats,
    WorkflowRunItem,
} from "./types.js";

function record(value: unknown): Record<string, unknown> {
    return value && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
}

function stringValue(value: unknown, maxLength = 500): string | null {
    return typeof value === "string" && value.length > 0 && value.length <= maxLength
        ? value
        : null;
}

function numberValue(value: unknown): number | null {
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function booleanValue(value: unknown): boolean {
    return value === true;
}

export function validDate(value: unknown): string | null {
    const candidate = stringValue(value, 100);
    if (!candidate) return null;
    const time = Date.parse(candidate);
    return Number.isNaN(time) ? null : new Date(time).toISOString();
}

function dateFromEpoch(value: unknown): string | null {
    const seconds = numberValue(value);
    if (seconds === null) return null;
    try {
        return validDate(new Date(seconds * 1000).toISOString());
    } catch {
        return null;
    }
}

function headerNumber(headers: Headers, name: string): number | null {
    const raw = headers.get(name);
    if (raw === null || raw.trim() === "") return null;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
}

function validGithubUrl(value: unknown): string | null {
    const candidate = stringValue(value, 2000);
    if (!candidate) return null;
    try {
        const url = new URL(candidate);
        return url.protocol === "https:" &&
            url.hostname === "github.com" &&
            url.pathname.startsWith("/naruyaizumi/liora")
            ? url.href
            : null;
    } catch {
        return null;
    }
}

function validAvatarUrl(value: unknown): string | null {
    const candidate = stringValue(value, 2000);
    if (!candidate) return null;
    try {
        const url = new URL(candidate);
        const allowed =
            url.hostname === "github.com" ||
            url.hostname === "avatars.githubusercontent.com" ||
            url.hostname === "user-images.githubusercontent.com";
        return url.protocol === "https:" && allowed ? url.href : null;
    } catch {
        return null;
    }
}

function stringArray(value: unknown): string[] {
    return Array.isArray(value)
        ? value
              .filter(
                  (item): item is string =>
                      typeof item === "string" && item.length > 0 && item.length <= 100
              )
              .slice(0, 30)
        : [];
}

function mapArray<T>(value: unknown, normalize: (item: unknown) => T | null): T[] {
    if (!Array.isArray(value)) return [];
    return value
        .slice(0, 100)
        .map(normalize)
        .filter((item): item is T => item !== null);
}

export function normalizeRepository(value: unknown): RepositoryStats | null {
    const repo = record(value);
    const url = validGithubUrl(repo.html_url);
    if (!url) return null;
    const license = record(repo.license);
    return {
        name: stringValue(repo.name, 100) ?? githubRepository.name,
        description: stringValue(repo.description, 1000),
        url,
        defaultBranch: stringValue(repo.default_branch, 200),
        stars: numberValue(repo.stargazers_count),
        forks: numberValue(repo.forks_count),
        watchers: numberValue(repo.subscribers_count),
        openIssues: numberValue(repo.open_issues_count),
        sizeKb: numberValue(repo.size),
        createdAt: validDate(repo.created_at),
        updatedAt: validDate(repo.updated_at),
        pushedAt: validDate(repo.pushed_at),
        license: stringValue(license.spdx_id, 100),
        topics: stringArray(repo.topics),
    };
}

export function normalizeCommit(value: unknown): CommitItem | null {
    const item = record(value);
    const sha = stringValue(item.sha, 100);
    const url = validGithubUrl(item.html_url);
    const details = record(item.commit);
    if (!sha || !url) return null;
    const author = record(item.author);
    const commitAuthor = record(details.author);
    return {
        sha,
        shortSha: sha.slice(0, 7),
        message: stringValue(details.message, 1000) ?? "Commit message unavailable",
        url,
        authorName: stringValue(author.login, 200) ?? stringValue(commitAuthor.name, 200),
        authorAvatar: validAvatarUrl(author.avatar_url),
        date: validDate(commitAuthor.date),
    };
}

export function normalizeRelease(value: unknown): ReleaseItem | null {
    const item = record(value);
    const tag = stringValue(item.tag_name, 200);
    const url = validGithubUrl(item.html_url);
    if (!tag || !url) return null;
    const assets = Array.isArray(item.assets)
        ? item.assets
              .slice(0, 50)
              .map((assetValue) => {
                  const asset = record(assetValue);
                  const assetUrl = validGithubUrl(asset.browser_download_url);
                  const name = stringValue(asset.name, 300);
                  if (!assetUrl || !name) return null;
                  return {
                      name,
                      size: numberValue(asset.size),
                      downloads: numberValue(asset.download_count),
                      url: assetUrl,
                  };
              })
              .filter((asset): asset is ReleaseItem["assets"][number] => asset !== null)
        : [];
    return {
        tag,
        name: stringValue(item.name, 300) ?? tag,
        url,
        publishedAt: validDate(item.published_at),
        prerelease: booleanValue(item.prerelease),
        draft: booleanValue(item.draft),
        assets,
    };
}

export function normalizePullRequest(value: unknown): PullRequestItem | null {
    const item = record(value);
    const number = numberValue(item.number);
    const title = stringValue(item.title, 500);
    const url = validGithubUrl(item.html_url);
    const user = record(item.user);
    if (!number || !title || !url) return null;
    const mergedAt = validDate(item.merged_at);
    return {
        number,
        title,
        url,
        state: mergedAt ? "merged" : item.state === "open" ? "open" : "closed",
        createdAt: validDate(item.created_at),
        updatedAt: validDate(item.updated_at),
        closedAt: validDate(item.closed_at),
        mergedAt,
        userName: stringValue(user.login, 200),
        userAvatar: validAvatarUrl(user.avatar_url),
        labels: Array.isArray(item.labels)
            ? item.labels
                  .map((label) => stringValue(record(label).name, 100))
                  .filter((label): label is string => Boolean(label))
            : [],
        draft: booleanValue(item.draft),
    };
}

export function normalizeIssue(value: unknown): IssueItem | null {
    const item = record(value);
    if (item.pull_request) return null;
    const number = numberValue(item.number);
    const title = stringValue(item.title, 500);
    const url = validGithubUrl(item.html_url);
    const user = record(item.user);
    if (!number || !title || !url) return null;
    return {
        number,
        title,
        url,
        state: item.state === "open" ? "open" : "closed",
        createdAt: validDate(item.created_at),
        updatedAt: validDate(item.updated_at),
        closedAt: validDate(item.closed_at),
        userName: stringValue(user.login, 200),
        labels: Array.isArray(item.labels)
            ? item.labels
                  .map((label) => stringValue(record(label).name, 100))
                  .filter((label): label is string => Boolean(label))
            : [],
        comments: numberValue(item.comments),
    };
}

export function normalizeContributor(value: unknown): ContributorItem | null {
    const item = record(value);
    const name = stringValue(item.login, 200);
    const url =
        validGithubUrl(item.html_url) ??
        (name ? `https://github.com/${encodeURIComponent(name)}` : null);
    if (!name || !url || !url.startsWith("https://github.com/")) return null;
    return {
        name,
        url,
        avatar: validAvatarUrl(item.avatar_url),
        contributions: numberValue(item.contributions),
        type: stringValue(item.type, 50),
    };
}

function branchPath(value: string): string {
    return value
        .split("/")
        .map((part) => encodeURIComponent(part))
        .join("/");
}

export function normalizeBranch(value: unknown): BranchItem | null {
    const item = record(value);
    const name = stringValue(item.name, 200);
    const commit = record(item.commit);
    const sha = stringValue(commit.sha, 100);
    if (!name || /[\u0000-\u001f]/.test(name)) return null;
    return {
        name,
        url: `${githubRepository.url}/tree/${branchPath(name)}`,
        protected: booleanValue(item.protected),
        commitSha: sha,
        commitUrl: sha ? `${githubRepository.url}/commit/${encodeURIComponent(sha)}` : null,
    };
}

export function normalizeTag(value: unknown): TagItem | null {
    const item = record(value);
    const name = stringValue(item.name, 200);
    const commit = record(item.commit);
    const sha = stringValue(commit.sha, 100);
    if (!name || /[\u0000-\u001f]/.test(name)) return null;
    return { name, url: `${githubRepository.url}/tree/${branchPath(name)}`, commitSha: sha };
}

export function normalizeWorkflowRun(value: unknown): WorkflowRunItem | null {
    const item = record(value);
    const id = numberValue(item.id);
    const url = validGithubUrl(item.html_url);
    if (!id || !url) return null;
    return {
        id,
        name: stringValue(item.name, 300) ?? `Workflow ${id}`,
        url,
        status: stringValue(item.status, 100),
        conclusion: stringValue(item.conclusion, 100),
        event: stringValue(item.event, 100),
        branch: stringValue(item.head_branch, 200),
        createdAt: validDate(item.created_at),
        updatedAt: validDate(item.updated_at),
    };
}

export function normalizeRateLimit(headers: Headers): GithubRateLimit {
    return {
        limit: headerNumber(headers, "x-ratelimit-limit"),
        remaining: headerNumber(headers, "x-ratelimit-remaining"),
        reset: dateFromEpoch(headerNumber(headers, "x-ratelimit-reset")),
    };
}

function normalizeTraffic(value: GithubSnapshotInput["traffic"]): TrafficStats | null {
    const views = record(value?.views);
    const clones = record(value?.clones);
    const viewCount = numberValue(views.count);
    const cloneCount = numberValue(clones.count);
    if (viewCount === null && cloneCount === null) return null;
    return {
        views: viewCount,
        uniqueVisitors: numberValue(views.uniques),
        clones: cloneCount,
        uniqueClones: numberValue(clones.uniques),
        startedAt: validDate(views.timestamp ?? clones.timestamp),
        endedAt: null,
    };
}

function deriveCommitActivity(
    commits: CommitItem[],
    stats: unknown
): { points: CommitActivityPoint[]; source: GithubSnapshot["commitActivitySource"] } {
    if (Array.isArray(stats)) {
        const points = stats
            .map((value) => {
                const item = record(value);
                const week = numberValue(item.week);
                const count = numberValue(item.total);
                if (week === null || count === null) return null;
                const date = dateFromEpoch(week);
                return date ? { week: date, count } : null;
            })
            .filter((point): point is CommitActivityPoint => point !== null)
            .sort((a, b) => a.week.localeCompare(b.week));
        if (points.length) return { points, source: "github-stats" };
    }
    const weeks = new Map<string, number>();
    commits.forEach((commit) => {
        if (!commit.date) return;
        const date = new Date(commit.date);
        const daysSinceMonday = (date.getUTCDay() + 6) % 7;
        date.setUTCDate(date.getUTCDate() - daysSinceMonday);
        date.setUTCHours(0, 0, 0, 0);
        const week = date.toISOString();
        weeks.set(week, (weeks.get(week) ?? 0) + 1);
    });
    const points = [...weeks.entries()]
        .map(([week, count]) => ({ week, count }))
        .sort((a, b) => a.week.localeCompare(b.week));
    return { points, source: points.length ? "bounded-commits" : "unavailable" };
}

export function normalizeSnapshot(
    input: GithubSnapshotInput,
    options: SnapshotOptions
): GithubSnapshot {
    const commits = mapArray(input.commits, normalizeCommit);
    const activity = deriveCommitActivity(commits, input.commitStats);
    return {
        version: 1,
        generatedAt: validDate(options.generatedAt) ?? new Date(0).toISOString(),
        synchronizedAt: validDate(options.synchronizedAt),
        source: options.source,
        syncMode: options.syncMode,
        stale: options.stale,
        freshness: options.freshness,
        repository: githubRepository,
        repo: normalizeRepository(input.repo),
        latestCommit: commits[0] ?? null,
        commits,
        releases: mapArray(input.releases, normalizeRelease).filter((release) => !release.draft),
        pullRequests: mapArray(input.pulls, normalizePullRequest),
        issues: mapArray(input.issues, normalizeIssue),
        contributors: mapArray(input.contributors, normalizeContributor),
        branches: mapArray(input.branches, normalizeBranch),
        tags: mapArray(input.tags, normalizeTag),
        workflowRuns: mapArray(
            input.workflowRuns && typeof input.workflowRuns === "object"
                ? record(input.workflowRuns).workflow_runs
                : null,
            normalizeWorkflowRun
        ),
        commitActivity: activity.points,
        commitActivitySource: activity.source,
        traffic: normalizeTraffic(input.traffic),
        rateLimit: input.rateLimit ?? { limit: null, remaining: null, reset: null },
        errors: stringArray(input.errors).slice(0, 20),
        links: {
            commits: `${githubRepository.url}/commits`,
            releases: `${githubRepository.url}/releases`,
            pulls: `${githubRepository.url}/pulls`,
            issues: `${githubRepository.url}/issues`,
            actions: `${githubRepository.url}/actions`,
            contributors: `${githubRepository.url}/graphs/contributors`,
        },
    };
}

export function emptySnapshot(options: SnapshotOptions, errors: string[] = []): GithubSnapshot {
    return normalizeSnapshot({ errors }, options);
}

export function remapSnapshot(
    snapshot: GithubSnapshot,
    source: GithubSnapshot["source"],
    stale: boolean,
    generatedAt: string
): GithubSnapshot {
    return {
        ...snapshot,
        generatedAt: validDate(generatedAt) ?? snapshot.generatedAt,
        source,
        stale,
        freshness: stale ? "stale" : snapshot.synchronizedAt ? "fresh" : "unknown",
    };
}

export function isGithubSnapshot(value: unknown): value is GithubSnapshot {
    if (!value || typeof value !== "object") return false;
    const candidate = value as Partial<GithubSnapshot>;
    const arrays = [
        candidate.commits,
        candidate.releases,
        candidate.pullRequests,
        candidate.issues,
        candidate.contributors,
        candidate.branches,
        candidate.tags,
        candidate.workflowRuns,
        candidate.commitActivity,
        candidate.errors,
    ];
    return (
        candidate.version === 1 &&
        candidate.repository?.fullName === githubRepository.fullName &&
        Boolean(validDate(candidate.generatedAt)) &&
        arrays.every(Array.isArray) &&
        ["github-api", "kv-cache", "stale-cache", "static-build", "unavailable"].includes(
            candidate.source ?? ""
        ) &&
        ["webhook+on-request", "on-request", "scheduled-build", "unavailable"].includes(
            candidate.syncMode ?? ""
        ) &&
        typeof candidate.stale === "boolean"
    );
}
