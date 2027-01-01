import type { NotionPageNode, NotionRichText } from "./types.js";

function richText(value: unknown): string {
    if (!Array.isArray(value)) return "";
    return value
        .map(
            (item) =>
                (item as NotionRichText).plain_text || (item as NotionRichText).text?.content || ""
        )
        .join("");
}

function truncate(value: string, maxLength = 158): string {
    const text = value.replace(/\s+/g, " ").trim();
    if (text.length <= maxLength) return text;
    const candidate = text.slice(0, maxLength - 1);
    const wordBoundary = candidate.lastIndexOf(" ");
    return `${candidate.slice(0, wordBoundary > 80 ? wordBoundary : maxLength - 1).trim()}…`;
}

export function getPageDescription(node: NotionPageNode): string {
    for (const property of Object.values(node.page.properties)) {
        const candidate = property as {
            type?: string;
            description?: NotionRichText[];
            rich_text?: NotionRichText[];
        };
        if (candidate.type === "description" || candidate.type === "rich_text") {
            const description = truncate(richText(candidate.description || candidate.rich_text));
            if (description) return description;
        }
    }

    for (const block of node.blocks) {
        if (block.type !== "paragraph") continue;
        const data = block as unknown as { paragraph?: { rich_text?: NotionRichText[] } };
        const description = truncate(richText(data.paragraph?.rich_text));
        if (description) return description;
    }

    return `Read ${node.title} in the Liora documentation.`;
}
