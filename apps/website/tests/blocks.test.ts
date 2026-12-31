import { describe, it, expect } from "bun:test";
import {
    escapeHtml,
    sanitizeUrl,
    renderRichText,
    renderBlock,
    renderBlocks,
    extractHeadings,
} from "../src/lib/notion/blocks.js";
import type { NotionBlock, NotionRichText } from "../src/lib/notion/types.js";

describe("escapeHtml", () => {
    it("escapes HTML special characters", () => {
        expect(escapeHtml("<script>alert('xss')</script>")).toBe(
            "&lt;script&gt;alert(&#x27;xss&#x27;)&lt;/script&gt;"
        );
    });

    it("escapes ampersands", () => {
        expect(escapeHtml("a & b")).toBe("a &amp; b");
    });

    it("escapes quotes", () => {
        expect(escapeHtml('"hello"')).toBe("&quot;hello&quot;");
    });
});

describe("sanitizeUrl", () => {
    it("allows http URLs", () => {
        expect(sanitizeUrl("http://example.com")).toBe("http://example.com");
    });

    it("allows https URLs", () => {
        expect(sanitizeUrl("https://example.com/path")).toBe("https://example.com/path");
    });

    it("rejects javascript: URLs", () => {
        expect(sanitizeUrl("javascript:alert(1)")).toBeNull();
    });

    it("rejects data: URLs", () => {
        expect(sanitizeUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    });

    it("rejects invalid URLs", () => {
        expect(sanitizeUrl("not a url")).toBeNull();
    });
});

describe("renderRichText", () => {
    it("renders plain text", () => {
        const richText: NotionRichText[] = [
            { type: "text", plain_text: "Hello world", text: { content: "Hello world" } },
        ];
        expect(renderRichText(richText)).toBe("Hello world");
    });

    it("renders bold text", () => {
        const richText: NotionRichText[] = [
            {
                type: "text",
                plain_text: "bold",
                annotations: { bold: true },
                text: { content: "bold" },
            },
        ];
        expect(renderRichText(richText)).toBe("<strong>bold</strong>");
    });

    it("renders code text", () => {
        const richText: NotionRichText[] = [
            {
                type: "text",
                plain_text: "code",
                annotations: { code: true },
                text: { content: "code" },
            },
        ];
        expect(renderRichText(richText)).toBe("<code>code</code>");
    });

    it("renders links with safe URLs", () => {
        const richText: NotionRichText[] = [
            {
                type: "text",
                plain_text: "click here",
                text: { content: "click here", link: { url: "https://example.com" } },
            },
        ];
        expect(renderRichText(richText)).toBe(
            '<a href="https://example.com" rel="noopener noreferrer">click here</a>'
        );
    });

    it("rejects javascript: links", () => {
        const richText: NotionRichText[] = [
            {
                type: "text",
                plain_text: "click",
                text: { content: "click", link: { url: "javascript:alert(1)" } },
            },
        ];
        const result = renderRichText(richText);
        expect(result).not.toContain("javascript:");
        expect(result).not.toContain("<a");
    });

    it("escapes HTML in text content", () => {
        const richText: NotionRichText[] = [
            { type: "text", plain_text: "<b>not bold</b>", text: { content: "<b>not bold</b>" } },
        ];
        expect(renderRichText(richText)).toBe("&lt;b&gt;not bold&lt;/b&gt;");
    });
});

describe("renderBlock", () => {
    it("renders paragraph blocks", () => {
        const block: NotionBlock = {
            id: "1",
            type: "paragraph",
            paragraph: {
                rich_text: [{ type: "text", plain_text: "Hello", text: { content: "Hello" } }],
            },
        };
        expect(renderBlock(block)).toBe("<p>Hello</p>");
    });

    it("renders heading blocks", () => {
        const block: NotionBlock = {
            id: "1",
            type: "heading_2",
            heading_2: {
                rich_text: [{ type: "text", plain_text: "Title", text: { content: "Title" } }],
            },
        };
        expect(renderBlock(block)).toBe("<h2>Title</h2>");
    });

    it("renders code blocks with escaped content", () => {
        const block: NotionBlock = {
            id: "1",
            type: "code",
            code: {
                rich_text: [
                    {
                        type: "text",
                        plain_text: "const x = 1 < 2;",
                        text: { content: "const x = 1 < 2;" },
                    },
                ],
                language: "javascript",
            },
        };
        const result = renderBlock(block);
        expect(result).toContain("language-javascript");
        expect(result).toContain("&lt;");
        expect(result).not.toContain("< 2");
    });

    it("renders divider blocks", () => {
        const block: NotionBlock = { id: "1", type: "divider" };
        expect(renderBlock(block)).toBe("<hr>");
    });

    it("returns null for unsupported blocks", () => {
        const block: NotionBlock = { id: "1", type: "unsupported_type" };
        expect(renderBlock(block)).toBeNull();
    });

    it("renders image blocks with safe URLs", () => {
        const block: NotionBlock = {
            id: "1",
            type: "image",
            image: {
                type: "external",
                external: { url: "https://example.com/image.png" },
                caption: [{ type: "text", plain_text: "An image", text: { content: "An image" } }],
            },
        };
        const result = renderBlock(block);
        expect(result).toContain('src="https://example.com/image.png"');
        expect(result).toContain('alt="An image"');
    });

    it("rejects image blocks with javascript: URLs", () => {
        const block: NotionBlock = {
            id: "1",
            type: "image",
            image: {
                type: "external",
                external: { url: "javascript:alert(1)" },
            },
        };
        expect(renderBlock(block)).toBeNull();
    });
});

describe("renderBlocks", () => {
    it("groups bulleted list items into ul", () => {
        const blocks: NotionBlock[] = [
            {
                id: "1",
                type: "bulleted_list_item",
                bulleted_list_item: {
                    rich_text: [
                        { type: "text", plain_text: "Item 1", text: { content: "Item 1" } },
                    ],
                },
            },
            {
                id: "2",
                type: "bulleted_list_item",
                bulleted_list_item: {
                    rich_text: [
                        { type: "text", plain_text: "Item 2", text: { content: "Item 2" } },
                    ],
                },
            },
        ];
        const result = renderBlocks(blocks);
        expect(result).toBe("<ul><li>Item 1</li><li>Item 2</li></ul>");
    });

    it("groups numbered list items into ol", () => {
        const blocks: NotionBlock[] = [
            {
                id: "1",
                type: "numbered_list_item",
                numbered_list_item: {
                    rich_text: [{ type: "text", plain_text: "First", text: { content: "First" } }],
                },
            },
            {
                id: "2",
                type: "numbered_list_item",
                numbered_list_item: {
                    rich_text: [
                        { type: "text", plain_text: "Second", text: { content: "Second" } },
                    ],
                },
            },
        ];
        const result = renderBlocks(blocks);
        expect(result).toBe("<ol><li>First</li><li>Second</li></ol>");
    });

    it("separates different list types", () => {
        const blocks: NotionBlock[] = [
            {
                id: "1",
                type: "bulleted_list_item",
                bulleted_list_item: {
                    rich_text: [
                        { type: "text", plain_text: "Bullet", text: { content: "Bullet" } },
                    ],
                },
            },
            {
                id: "2",
                type: "numbered_list_item",
                numbered_list_item: {
                    rich_text: [
                        { type: "text", plain_text: "Number", text: { content: "Number" } },
                    ],
                },
            },
        ];
        const result = renderBlocks(blocks);
        expect(result).toBe("<ul><li>Bullet</li></ul>\n<ol><li>Number</li></ol>");
    });
});

describe("extractHeadings", () => {
    it("extracts headings with correct levels", () => {
        const blocks: NotionBlock[] = [
            {
                id: "1",
                type: "heading_1",
                heading_1: {
                    rich_text: [
                        { type: "text", plain_text: "Main Title", text: { content: "Main Title" } },
                    ],
                },
            },
            {
                id: "2",
                type: "heading_2",
                heading_2: {
                    rich_text: [
                        { type: "text", plain_text: "Section", text: { content: "Section" } },
                    ],
                },
            },
            {
                id: "3",
                type: "heading_3",
                heading_3: {
                    rich_text: [
                        { type: "text", plain_text: "Subsection", text: { content: "Subsection" } },
                    ],
                },
            },
        ];
        const headings = extractHeadings(blocks);
        expect(headings).toHaveLength(3);
        expect(headings[0]).toMatchObject({ level: 1, text: "Main Title" });
        expect(headings[1]).toMatchObject({ level: 2, text: "Section" });
        expect(headings[2]).toMatchObject({ level: 3, text: "Subsection" });
    });

    it("generates unique IDs", () => {
        const blocks: NotionBlock[] = [
            {
                id: "1",
                type: "heading_2",
                heading_2: {
                    rich_text: [{ type: "text", plain_text: "Same", text: { content: "Same" } }],
                },
            },
            {
                id: "2",
                type: "heading_2",
                heading_2: {
                    rich_text: [{ type: "text", plain_text: "Same", text: { content: "Same" } }],
                },
            },
        ];
        const headings = extractHeadings(blocks);
        expect(headings[0].id).not.toBe(headings[1].id);
    });
});
