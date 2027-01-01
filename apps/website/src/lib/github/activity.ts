export interface ProjectActivity {
    defaultBranch: string;
    pushedAt: string | null;
    release: {
        tag: string;
        name: string;
        url: string;
        publishedAt: string | null;
    } | null;
    isLive: boolean;
}

const repositoryUrl = "https://api.github.com/repos/naruyaizumi/liora";
const releaseUrl = `${repositoryUrl}/releases/latest`;

function stringValue(value: unknown): string | null {
    return typeof value === "string" && value.length > 0 ? value : null;
}

function validDate(value: string | null): string | null {
    return value && !Number.isNaN(Date.parse(value)) ? value : null;
}

function validReleaseUrl(value: unknown): string | null {
    const candidate = stringValue(value);
    if (!candidate) return null;
    try {
        const url = new URL(candidate);
        return url.protocol === "https:" &&
            url.hostname === "github.com" &&
            url.pathname.startsWith("/naruyaizumi/liora/")
            ? url.href
            : null;
    } catch {
        return null;
    }
}

export function normalizeActivity(repo: unknown, release: unknown): ProjectActivity {
    const repoRecord = repo && typeof repo === "object" ? (repo as Record<string, unknown>) : {};
    const releaseRecord =
        release && typeof release === "object" ? (release as Record<string, unknown>) : {};
    const tag = stringValue(releaseRecord.tag_name);
    const url = validReleaseUrl(releaseRecord.html_url);
    const publishedAt = validDate(stringValue(releaseRecord.published_at));

    return {
        defaultBranch: stringValue(repoRecord.default_branch) ?? "main",
        pushedAt: validDate(stringValue(repoRecord.pushed_at)),
        release:
            tag && url
                ? {
                      tag,
                      name: stringValue(releaseRecord.name) ?? tag,
                      url,
                      publishedAt,
                  }
                : null,
        isLive: Boolean(stringValue(repoRecord.default_branch)),
    };
}

let cachedActivity: Promise<ProjectActivity> | null = null;

async function fetchProjectActivity(): Promise<ProjectActivity> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);

    try {
        const headers = {
            Accept: "application/vnd.github+json",
            "User-Agent": "Liora-Website-Build",
            "X-GitHub-Api-Version": "2022-11-28",
        };
        const [repoResponse, releaseResponse] = await Promise.all([
            fetch(repositoryUrl, { headers, signal: controller.signal }),
            fetch(releaseUrl, { headers, signal: controller.signal }),
        ]);
        if (!repoResponse.ok)
            throw new Error(`GitHub repository request returned ${repoResponse.status}`);
        const repo: unknown = await repoResponse.json();
        const release: unknown = releaseResponse.ok ? await releaseResponse.json() : null;
        return normalizeActivity(repo, release);
    } catch {
        return normalizeActivity(null, null);
    } finally {
        clearTimeout(timeout);
    }
}

export function getProjectActivity(): Promise<ProjectActivity> {
    cachedActivity ??= fetchProjectActivity();
    return cachedActivity;
}
