import { describe, expect, it } from "bun:test";
import { getPageDescription } from "../src/lib/notion/metadata.js";
import type { NotionPageNode } from "../src/lib/notion/types.js";

function createNode(
    properties: Record<string, unknown> = {},
    blocks: NotionPageNode["blocks"] = []
): NotionPageNode {
    return {
        title: "Example page",
        blocks,
        page: { properties },
    } as unknown as NotionPageNode;
}

describe("getPageDescription", () => {
    it("uses an explicit Notion description property", () => {
        const node = createNode({
            description: {
                type: "description",
                description: [{ type: "text", plain_text: "A specific page summary." }],
            },
        });
        expect(getPageDescription(node)).toBe("A specific page summary.");
    });

    it("uses the first paragraph when no description property exists", () => {
        const node = createNode({}, [
            {
                id: "paragraph",
                type: "paragraph",
                paragraph: {
                    rich_text: [
                        {
                            type: "text",
                            plain_text:
                                "  Installation   instructions\nfor the current repository.  ",
                        },
                    ],
                },
            },
        ]);
        expect(getPageDescription(node)).toBe(
            "Installation instructions for the current repository."
        );
    });

    it("falls back to a page-specific description", () => {
        expect(getPageDescription(createNode())).toBe(
            "Read Example page in the Liora documentation."
        );
    });
});
