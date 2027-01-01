import { normalizeRateLimit, normalizeSnapshot } from "./normalize.js";
import { githubRepository } from "./types.js";
import type {
    GithubRateLimit,
    GithubSnapshot,
    GithubSnapshotInput,
    GithubSyncMode,
} from "./types.js";

export interface GithubClientOptions {
    token?: string;
    timeoutMs?: number;
    retries?: number;
    concurrency?: number;
    syncMode?: GithubSyncMode;
    fetcher?: typeof fetch;
    now?: () => Date;
    sleep?: (milliseconds: number) => Promise<void>;
}

interface Endpoint {
    key: keyof GithubSnapshotInput | "views" | "clones";
    path: string;
    required?: boolean;
    enabled?: boolean;
    allowAccepted?: boolean;
}

interface EndpointSuccess {
    endpoint: Endpoint;
    data: unknown;
    headers: Headers;
}

export class GithubRequestError extends Error {
    constructor(
        message: string,
        readonly status: number,
        readonly rateLimit: GithubRateLimit,
        readonly retryAfterMs: number | null = null
    ) {
        super(message);
        this.name = "GithubRequestError";
    }
}

const endpoints: Endpoint[] = [
    { key: "repo", path: "", required: true },
    { key: "commits", path: "/commits?per_page=100" },
    { key: "releases", path: "/releases?per_page=30" },
    { key: "pulls", path: "/pulls?state=all&per_page=100&sort=updated&direction=desc" },
    { key: "issues", path: "/issues?state=all&per_page=100&sort=updated&direction=desc" },
    { key: "contributors", path: "/contributors?per_page=100&anon=false" },
    { key: "branches", path: "/branches?per_page=100" },
    { key: "tags", path: "/tags?per_page=100" },
    { key: "workflowRuns", path: "/actions/runs?per_page=30" },
    { key: "commitStats", path: "/stats/commit_activity", allowAccepted: true },
    { key: "views", path: "/traffic/views", enabled: false },
    { key: "clones", path: "/traffic/clones", enabled: false },
];

function retryDelay(response: Response, attempt: number): number {
    const header = response.headers.get("retry-after");
    if (header) {
        const seconds = Number(header);
        if (Number.isFinite(seconds) && seconds >= 0) return Math.min(2000, seconds * 1000);
        const date = Date.parse(header);
        if (!Number.isNaN(date)) return Math.min(2000, Math.max(0, date - Date.now()));
    }
    return Math.min(2000, 250 * 2 ** attempt);
}

async function readJson(response: Response, maxBytes = 8_000_000): Promise<unknown> {
    const declared = Number(response.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > maxBytes)
        throw new GithubRequestError(
            "GitHub response exceeded the size limit",
            response.status,
            normalizeRateLimit(response.headers)
        );
    if (!response.body) return null;
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
            await reader.cancel();
            throw new GithubRequestError(
                "GitHub response exceeded the size limit",
                response.status,
                normalizeRateLimit(response.headers)
            );
        }
        chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    chunks.forEach((chunk) => {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
    });
    const text = new TextDecoder().decode(bytes).trim();
    return text ? JSON.parse(text) : null;
}

async function requestEndpoint(
    endpoint: Endpoint,
    options: GithubClientOptions
): Promise<EndpointSuccess> {
    const fetcher = options.fetcher ?? fetch;
    const retries = Math.max(0, Math.min(3, options.retries ?? 2));
    const timeoutMs = Math.max(100, Math.min(15_000, options.timeoutMs ?? 5000));
    const sleep =
        options.sleep ??
        ((milliseconds: number) =>
            new Promise<void>((resolve) => setTimeout(resolve, milliseconds)));
    const url = `${githubRepository.apiUrl}${endpoint.path}`;
    let lastError: GithubRequestError | null = null;

    for (let attempt = 0; attempt <= retries; attempt += 1) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const headers: Record<string, string> = {
                Accept: "application/vnd.github+json",
                "User-Agent": "Liora-Website-Snapshot",
                "X-GitHub-Api-Version": "2022-11-28",
            };
            if (options.token) headers.Authorization = `Bearer ${options.token}`;
            const response = await fetcher(url, { headers, signal: controller.signal });
            if (endpoint.allowAccepted && response.status === 202)
                return { endpoint, data: null, headers: response.headers };
            if (!response.ok) {
                const rateLimit = normalizeRateLimit(response.headers);
                const delay = retryDelay(response, attempt);
                const transient = response.status === 429 || response.status >= 500;
                const error = new GithubRequestError(
                    `GitHub ${endpoint.key} request returned ${response.status}`,
                    response.status,
                    rateLimit,
                    delay
                );
                if (transient && attempt < retries) {
                    lastError = error;
                    await sleep(delay);
                    continue;
                }
                throw error;
            }
            const data = await readJson(response);
            return { endpoint, data, headers: response.headers };
        } catch (error) {
            const requestError =
                error instanceof GithubRequestError
                    ? error
                    : new GithubRequestError(
                          controller.signal.aborted
                              ? `GitHub ${endpoint.key} request timed out`
                              : `GitHub ${endpoint.key} request failed`,
                          0,
                          { limit: null, remaining: null, reset: null }
                      );
            if (requestError.status === 0 && attempt < retries) {
                lastError = requestError;
                await sleep(Math.min(2000, 250 * 2 ** attempt));
                continue;
            }
            throw requestError;
        } finally {
            clearTimeout(timeout);
        }
    }
    throw (
        lastError ??
        new GithubRequestError(`GitHub ${endpoint.key} request failed`, 0, {
            limit: null,
            remaining: null,
            reset: null,
        })
    );
}

async function mapLimited<T, R>(
    items: T[],
    limit: number,
    worker: (item: T) => Promise<R>
): Promise<R[]> {
    const results = new Array<R>(items.length);
    let cursor = 0;
    const runners = Array.from({ length: Math.min(items.length, Math.max(1, limit)) }, async () => {
        while (cursor < items.length) {
            const index = cursor;
            cursor += 1;
            results[index] = await worker(items[index]);
        }
    });
    await Promise.all(runners);
    return results;
}

export async function fetchGithubSnapshot(
    options: GithubClientOptions = {}
): Promise<GithubSnapshot> {
    const enabled = endpoints.filter(
        (endpoint) =>
            endpoint.enabled !== false ||
            (options.token && (endpoint.key === "views" || endpoint.key === "clones"))
    );
    const settled = await mapLimited(
        enabled,
        Math.max(1, Math.min(6, options.concurrency ?? 4)),
        async (endpoint) => {
            try {
                return { success: true as const, value: await requestEndpoint(endpoint, options) };
            } catch (error) {
                return {
                    success: false as const,
                    endpoint,
                    error:
                        error instanceof GithubRequestError
                            ? error
                            : new GithubRequestError(
                                  error instanceof Error ? error.message : "GitHub request failed",
                                  0,
                                  { limit: null, remaining: null, reset: null }
                              ),
                };
            }
        }
    );
    const requiredFailure = settled.find((result) => !result.success && result.endpoint.required);
    if (requiredFailure && !requiredFailure.success) throw requiredFailure.error;

    const input: GithubSnapshotInput = {};
    const errors: string[] = [];
    let rateLimit: GithubRateLimit = { limit: null, remaining: null, reset: null };
    settled.forEach((result) => {
        const candidate = result.success
            ? normalizeRateLimit(result.value.headers)
            : result.error.rateLimit;
        if (
            candidate.remaining !== null &&
            (rateLimit.remaining === null || candidate.remaining < rateLimit.remaining)
        )
            rateLimit = candidate;
        if (!result.success) {
            errors.push(`${result.endpoint.key}: ${result.error.message}`);
            return;
        }
        const { endpoint, data } = result.value;
        if (endpoint.key === "views" || endpoint.key === "clones") {
            input.traffic = { ...input.traffic, [endpoint.key]: data };
        } else {
            switch (endpoint.key) {
                case "repo":
                    input.repo = data;
                    break;
                case "commits":
                    input.commits = data;
                    break;
                case "releases":
                    input.releases = data;
                    break;
                case "pulls":
                    input.pulls = data;
                    break;
                case "issues":
                    input.issues = data;
                    break;
                case "contributors":
                    input.contributors = data;
                    break;
                case "branches":
                    input.branches = data;
                    break;
                case "tags":
                    input.tags = data;
                    break;
                case "workflowRuns":
                    input.workflowRuns = data;
                    break;
                case "commitStats":
                    input.commitStats = data;
                    break;
            }
        }
    });
    input.rateLimit = rateLimit;
    input.errors = errors;
    const now = (options.now?.() ?? new Date()).toISOString();
    return normalizeSnapshot(input, {
        generatedAt: now,
        synchronizedAt: now,
        source: "github-api",
        syncMode: options.syncMode ?? "on-request",
        stale: false,
        freshness: "fresh",
    });
}
