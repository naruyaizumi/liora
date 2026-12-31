import { describe, it, expect, vi } from "vitest";
import { NotionClient, NotionApiError } from "../src/lib/notion/client.js";
import { ingestNotionContent, flattenPages, buildRouteMap } from "../src/lib/notion/ingest.js";
import type { NotionPage, NotionBlock } from "../src/lib/notion/types.js";

function createMockPage(id: string, title: string): NotionPage {
    return {
        id,
        object: "page",
        created_time: "2024-01-01T00:00:00.000Z",
        last_edited_time: "2024-01-01T00:00:00.000Z",
        created_by: { object: "user", id: "user1" },
        last_edited_by: { object: "user", id: "user1" },
        cover: null,
        icon: null,
        parent: { type: "page_id", page_id: "root" },
        archived: false,
        in_trash: false,
        properties: {
            title: {
                type: "title",
                title: [{ plain_text: title }],
            },
        },
        url: `https://notion.so/${id}`,
    };
}

function createMockBlock(id: string, type: string, data: Record<string, unknown>): NotionBlock {
    return { id, type, ...data };
}

describe("NotionClient", () => {
    it("throws when apiKey is missing", () => {
        expect(() => new NotionClient({ apiKey: "", rootPageId: "test" })).toThrow(
            "NOTION_API_KEY is required"
        );
    });

    it("throws when rootPageId is missing", () => {
        expect(() => new NotionClient({ apiKey: "test", rootPageId: "" })).toThrow(
            "NOTION_ROOT_PAGE_ID is required"
        );
    });

    it("creates client with valid config", () => {
        const client = new NotionClient({ apiKey: "test_key", rootPageId: "root_page" });
        expect(client.getRootPageId()).toBe("root_page");
    });

    it("handles API errors", async () => {
        const mockFetch = vi.fn().mockResolvedValue({
            ok: false,
            status: 404,
            json: () =>
                Promise.resolve({
                    object: "error",
                    status: 404,
                    code: "object_not_found",
                    message: "Not found",
                }),
        });

        const client = new NotionClient({
            apiKey: "test",
            rootPageId: "test",
            fetchFn: mockFetch as unknown as typeof fetch,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        });

        await expect(client.getPage("nonexistent")).rejects.toThrow(NotionApiError);
    });

    it("retries on rate limit (429)", async () => {
        let callCount = 0;
        const mockFetch = vi.fn().mockImplementation(() => {
            callCount++;
            if (callCount < 3) {
                return Promise.resolve({ ok: false, status: 429, json: () => Promise.resolve({}) });
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                json: () => Promise.resolve(createMockPage("page1", "Test")),
            });
        });

        const client = new NotionClient({
            apiKey: "test",
            rootPageId: "test",
            fetchFn: mockFetch as unknown as typeof fetch,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        });

        const page = await client.getPage("page1");
        expect(page.id).toBe("page1");
        expect(callCount).toBe(3);
    });

    it("paginates block children", async () => {
        let callCount = 0;
        const mockFetch = vi.fn().mockImplementation((_url: string) => {
            callCount++;
            if (callCount === 1) {
                return Promise.resolve({
                    ok: true,
                    json: () =>
                        Promise.resolve({
                            object: "list",
                            results: [
                                createMockBlock("b1", "paragraph", {
                                    paragraph: { rich_text: [] },
                                }),
                            ],
                            next_cursor: "cursor1",
                            has_more: true,
                        }),
                });
            }
            return Promise.resolve({
                ok: true,
                json: () =>
                    Promise.resolve({
                        object: "list",
                        results: [
                            createMockBlock("b2", "paragraph", { paragraph: { rich_text: [] } }),
                        ],
                        next_cursor: null,
                        has_more: false,
                    }),
            });
        });

        const client = new NotionClient({
            apiKey: "test",
            rootPageId: "test",
            fetchFn: mockFetch as unknown as typeof fetch,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        });

        const result = await client.getBlockChildren("page1");
        expect(result.results).toHaveLength(2);
        expect(callCount).toBe(2);
    });
});

describe("ingestNotionContent", () => {
    it("builds page hierarchy from Notion", async () => {
        const rootPage = createMockPage("root", "Documentation");
        const childPage = createMockPage("child1", "Getting Started");

        const mockFetch = vi.fn().mockImplementation((url: string) => {
            if (url.includes("/pages/root")) {
                return Promise.resolve({ ok: true, json: () => Promise.resolve(rootPage) });
            }
            if (url.includes("/pages/child1")) {
                return Promise.resolve({ ok: true, json: () => Promise.resolve(childPage) });
            }
            if (url.includes("/blocks/root/children")) {
                return Promise.resolve({
                    ok: true,
                    json: () =>
                        Promise.resolve({
                            object: "list",
                            results: [
                                createMockBlock("b1", "paragraph", {
                                    paragraph: {
                                        rich_text: [
                                            {
                                                type: "text",
                                                plain_text: "Welcome",
                                                text: { content: "Welcome" },
                                            },
                                        ],
                                    },
                                }),
                                createMockBlock("b2", "child_page", {
                                    child_page: { title: "Getting Started" },
                                }),
                            ],
                            next_cursor: null,
                            has_more: false,
                        }),
                });
            }
            if (url.includes("/blocks/child1/children")) {
                return Promise.resolve({
                    ok: true,
                    json: () =>
                        Promise.resolve({
                            object: "list",
                            results: [
                                createMockBlock("b3", "heading_1", {
                                    heading_1: {
                                        rich_text: [
                                            {
                                                type: "text",
                                                plain_text: "Intro",
                                                text: { content: "Intro" },
                                            },
                                        ],
                                    },
                                }),
                            ],
                            next_cursor: null,
                            has_more: false,
                        }),
                });
            }
            return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
        });

        const client = new NotionClient({
            apiKey: "test",
            rootPageId: "root",
            fetchFn: mockFetch as unknown as typeof fetch,
            logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        });

        const nodes = await ingestNotionContent(client);
        expect(nodes).toHaveLength(1);
        expect(nodes[0].title).toBe("Documentation");
        expect(nodes[0].path).toBe("documentation");
    });
});

describe("flattenPages", () => {
    it("flattens nested page tree", () => {
        const nodes = [
            {
                page: createMockPage("root", "Root"),
                title: "Root",
                slug: "root",
                depth: 0,
                parentSlug: null,
                path: "root",
                blocks: [],
                children: [
                    {
                        page: createMockPage("child", "Child"),
                        title: "Child",
                        slug: "child",
                        depth: 1,
                        parentSlug: "root",
                        path: "root/child",
                        blocks: [],
                        children: [],
                    },
                ],
            },
        ];

        const flattened = flattenPages(nodes as never);
        expect(flattened).toHaveLength(2);
        expect(flattened[0].path).toBe("root");
        expect(flattened[1].path).toBe("root/child");
    });
});

describe("buildRouteMap", () => {
    it("creates route map with normalized paths", () => {
        const nodes = [
            {
                page: createMockPage("root", "Root"),
                title: "Root",
                slug: "root",
                depth: 0,
                parentSlug: null,
                path: "root",
                blocks: [],
                children: [],
            },
        ];

        const routeMap = buildRouteMap(nodes as never);
        expect(routeMap.has("/root")).toBe(true);
        expect(routeMap.has("/root/")).toBe(true);
    });
});
