import { describe, expect, it } from "bun:test";
import { extractHeadings, renderBlocks } from "../src/lib/notion/blocks.js";
import type { NotionBlock } from "../src/lib/notion/types.js";

const blocks: NotionBlock[] = [
    {
        id: "one",
        type: "heading_1",
        heading_1: { rich_text: [{ type: "text", plain_text: "Getting Started" }] },
    },
    {
        id: "two",
        type: "heading_2",
        heading_2: { rich_text: [{ type: "text", plain_text: "Getting Started" }] },
    },
];

describe("Notion heading rendering", () => {
    it("uses matching semantic IDs in HTML and the table of contents", () => {
        const headings = extractHeadings(blocks, 1);
        const html = renderBlocks(blocks, 1);
        expect(headings.map((heading) => heading.level)).toEqual([2, 3]);
        expect(headings[0].id).toBe("getting-started");
        expect(headings[1].id).toBe("getting-started-2");
        expect(html).toContain(`<h2 id="${headings[0].id}">`);
        expect(html).toContain(`<h3 id="${headings[1].id}">`);
    });
});
