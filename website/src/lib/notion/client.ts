import type { NotionBlock, NotionBlockChildrenResponse, NotionError, NotionPage } from "./types.js";

const NOTION_API_BASE = "https://api.notion.com/v1";
const NOTION_VERSION = "2022-06-28";
const MAX_RETRIES = 3;
const BASE_DELAY_MS = 500;

export class NotionApiError extends Error {
    status: number;
    code: string;

    constructor(message: string, status: number, code: string) {
        super(message);
        this.name = "NotionApiError";
        this.status = status;
        this.code = code;
    }
}

export interface NotionClientConfig {
    apiKey: string;
    rootPageId: string;
    fetchFn?: typeof fetch;
    logger?: {
        info: (msg: string) => void;
        warn: (msg: string) => void;
        error: (msg: string) => void;
    };
}

export class NotionClient {
    private apiKey: string;
    private rootPageId: string;
    private fetchFn: typeof fetch;
    private logger: NonNullable<NotionClientConfig["logger"]>;
    private mediaCache = new Map<string, Promise<Buffer | null>>();

    constructor(config: NotionClientConfig) {
        if (!config.apiKey) {
            throw new Error("NOTION_API_KEY is required");
        }
        if (!config.rootPageId) {
            throw new Error("NOTION_ROOT_PAGE_ID is required");
        }
        this.apiKey = config.apiKey;
        this.rootPageId = config.rootPageId;
        this.fetchFn = config.fetchFn ?? fetch;
        this.logger = config.logger ?? console;
    }

    private async request<T>(path: string, init?: RequestInit): Promise<T> {
        const url = `${NOTION_API_BASE}${path}`;
        let lastError: Error | null = null;

        for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
            try {
                const res = await this.fetchFn(url, {
                    ...init,
                    headers: {
                        Authorization: `Bearer ${this.apiKey}`,
                        "Notion-Version": NOTION_VERSION,
                        "Content-Type": "application/json",
                        ...init?.headers,
                    },
                });

                if (res.status === 429 || res.status >= 500) {
                    const delay = BASE_DELAY_MS * Math.pow(2, attempt);
                    this.logger.warn(
                        `Notion API ${res.status}, retrying in ${delay}ms (attempt ${attempt + 1}/${MAX_RETRIES})`
                    );
                    await new Promise((r) => setTimeout(r, delay));
                    continue;
                }

                if (!res.ok) {
                    const body = (await res.json().catch(() => null)) as NotionError | null;
                    throw new NotionApiError(
                        body?.message ?? `Notion API error: ${res.status}`,
                        res.status,
                        body?.code ?? "unknown_error"
                    );
                }

                return (await res.json()) as T;
            } catch (err) {
                if (err instanceof NotionApiError) throw err;
                lastError = err instanceof Error ? err : new Error(String(err));
                const delay = BASE_DELAY_MS * Math.pow(2, attempt);
                this.logger.warn(
                    `Notion API network error, retrying in ${delay}ms (attempt ${attempt + 1}/${MAX_RETRIES})`
                );
                await new Promise((r) => setTimeout(r, delay));
            }
        }

        throw lastError ?? new Error("Notion API request failed after retries");
    }

    async getPage(pageId: string): Promise<NotionPage> {
        return this.request<NotionPage>(`/pages/${pageId}`);
    }

    async getBlockChildren(
        blockId: string
    ): Promise<{ results: NotionBlock[]; hasMore: boolean; nextCursor: string | null }> {
        const results: NotionBlock[] = [];
        let cursor: string | undefined;
        let hasMore = true;

        while (hasMore) {
            const query = cursor ? `?start_cursor=${cursor}&page_size=100` : "?page_size=100";
            const data = await this.request<NotionBlockChildrenResponse>(
                `/blocks/${blockId}/children${query}`
            );
            results.push(...data.results);
            hasMore = data.has_more;
            cursor = data.next_cursor ?? undefined;
        }

        return { results, hasMore: false, nextCursor: null };
    }

    async getChildPages(pageId: string): Promise<NotionPage[]> {
        const pages: NotionPage[] = [];
        let cursor: string | undefined;
        let hasMore = true;

        while (hasMore) {
            const query = cursor ? `?start_cursor=${cursor}&page_size=100` : "?page_size=100";
            const data = await this.request<NotionBlockChildrenResponse>(
                `/blocks/${pageId}/children${query}`
            );
            for (const block of data.results) {
                if (block.type === "child_page") {
                    try {
                        const fullPage = await this.getPage(block.id);
                        pages.push(fullPage);
                    } catch {
                        this.logger.warn(
                            `Could not fetch child page ${block.id} — may be inaccessible`
                        );
                    }
                }
            }
            hasMore = data.has_more;
            cursor = data.next_cursor ?? undefined;
        }

        return pages;
    }

    async downloadMedia(url: string): Promise<Buffer | null> {
        if (this.mediaCache.has(url)) {
            return this.mediaCache.get(url)!;
        }

        const promise = (async () => {
            try {
                const res = await this.fetchFn(url);
                if (!res.ok) {
                    this.logger.warn(`Failed to download media: ${res.status} ${url}`);
                    return null;
                }
                const contentType = res.headers.get("content-type") ?? "";
                if (!contentType.startsWith("image/") && !contentType.startsWith("video/")) {
                    this.logger.warn(`Skipping non-media content: ${contentType} ${url}`);
                    return null;
                }
                const arrayBuffer = await res.arrayBuffer();
                return Buffer.from(arrayBuffer);
            } catch (err) {
                this.logger.warn(`Media download error: ${err}`);
                return null;
            }
        })();

        this.mediaCache.set(url, promise);
        return promise;
    }

    getRootPageId(): string {
        return this.rootPageId;
    }
}
