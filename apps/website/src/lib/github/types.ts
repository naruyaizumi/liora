export const githubRepository = {
    owner: "naruyaizumi",
    name: "liora",
    fullName: "naruyaizumi/liora",
    url: "https://github.com/naruyaizumi/liora",
    apiUrl: "https://api.github.com/repos/naruyaizumi/liora",
} as const;

export type GithubSource =
    "github-api" | "kv-cache" | "stale-cache" | "static-build" | "unavailable";
export type GithubSyncMode =
    "webhook+on-request" | "on-request" | "scheduled-build" | "unavailable";
export type GithubFreshness = "fresh" | "stale" | "unknown";

export interface RepositoryStats {
    name: string;
    description: string | null;
    url: string;
    defaultBranch: string | null;
    stars: number | null;
    forks: number | null;
    watchers: number | null;
    openIssues: number | null;
    sizeKb: number | null;
    createdAt: string | null;
    updatedAt: string | null;
    pushedAt: string | null;
    license: string | null;
    topics: string[];
}

export interface CommitItem {
    sha: string;
    shortSha: string;
    message: string;
    url: string;
    authorName: string | null;
    authorAvatar: string | null;
    date: string | null;
}

export interface ReleaseAsset {
    name: string;
    size: number | null;
    downloads: number | null;
    url: string;
}

export interface ReleaseItem {
    tag: string;
    name: string;
    url: string;
    publishedAt: string | null;
    prerelease: boolean;
    draft: boolean;
    assets: ReleaseAsset[];
}

export interface PullRequestItem {
    number: number;
    title: string;
    url: string;
    state: "open" | "closed" | "merged";
    createdAt: string | null;
    updatedAt: string | null;
    closedAt: string | null;
    mergedAt: string | null;
    userName: string | null;
    userAvatar: string | null;
    labels: string[];
    draft: boolean;
}

export interface IssueItem {
    number: number;
    title: string;
    url: string;
    state: "open" | "closed";
    createdAt: string | null;
    updatedAt: string | null;
    closedAt: string | null;
    userName: string | null;
    labels: string[];
    comments: number | null;
}

export interface ContributorItem {
    name: string;
    url: string;
    avatar: string | null;
    contributions: number | null;
    type: string | null;
}

export interface BranchItem {
    name: string;
    url: string;
    protected: boolean;
    commitSha: string | null;
    commitUrl: string | null;
}

export interface TagItem {
    name: string;
    url: string;
    commitSha: string | null;
}

export interface WorkflowRunItem {
    id: number;
    name: string;
    url: string;
    status: string | null;
    conclusion: string | null;
    event: string | null;
    branch: string | null;
    createdAt: string | null;
    updatedAt: string | null;
}

export interface CommitActivityPoint {
    week: string;
    count: number;
}

export interface TrafficStats {
    views: number | null;
    uniqueVisitors: number | null;
    clones: number | null;
    uniqueClones: number | null;
    startedAt: string | null;
    endedAt: string | null;
}

export interface GithubRateLimit {
    limit: number | null;
    remaining: number | null;
    reset: string | null;
}

export interface GithubSnapshot {
    version: 1;
    generatedAt: string;
    synchronizedAt: string | null;
    source: GithubSource;
    syncMode: GithubSyncMode;
    stale: boolean;
    freshness: GithubFreshness;
    repository: typeof githubRepository;
    repo: RepositoryStats | null;
    latestCommit: CommitItem | null;
    commits: CommitItem[];
    releases: ReleaseItem[];
    pullRequests: PullRequestItem[];
    issues: IssueItem[];
    contributors: ContributorItem[];
    branches: BranchItem[];
    tags: TagItem[];
    workflowRuns: WorkflowRunItem[];
    commitActivity: CommitActivityPoint[];
    commitActivitySource: "github-stats" | "bounded-commits" | "unavailable";
    traffic: TrafficStats | null;
    rateLimit: GithubRateLimit;
    errors: string[];
    links: {
        commits: string;
        releases: string;
        pulls: string;
        issues: string;
        actions: string;
        contributors: string;
    };
}

export interface GithubSnapshotInput {
    repo?: unknown;
    commits?: unknown;
    releases?: unknown;
    pulls?: unknown;
    issues?: unknown;
    contributors?: unknown;
    branches?: unknown;
    tags?: unknown;
    workflowRuns?: unknown;
    commitStats?: unknown;
    traffic?: { views?: unknown; clones?: unknown };
    rateLimit?: GithubRateLimit;
    errors?: string[];
}

export interface SnapshotOptions {
    generatedAt: string;
    synchronizedAt: string | null;
    source: GithubSource;
    syncMode: GithubSyncMode;
    stale: boolean;
    freshness: GithubFreshness;
}
