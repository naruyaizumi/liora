import type { NotionBlock, NotionRichText } from "./types.js";

/**
 * Escape HTML to prevent XSS. Never render raw Notion HTML.
 */
export function escapeHtml(text: string): string {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#x27;");
}

/**
 * Validate that a URL is safe (http/https only, no javascript: etc.)
 */
export function sanitizeUrl(url: string): string | null {
    try {
        const parsed = new URL(url);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
            return url;
        }
        return null;
    } catch {
        return null;
    }
}

/**
 * Render Notion rich text array to safe HTML.
 */
export function renderRichText(richText: NotionRichText[]): string {
    if (!Array.isArray(richText)) return "";

    return richText
        .map((rt) => {
            let content = escapeHtml(rt.plain_text || rt.text?.content || "");
            const annotations = rt.annotations;

            if (annotations?.code) {
                content = `<code>${content}</code>`;
            }
            if (annotations?.bold) {
                content = `<strong>${content}</strong>`;
            }
            if (annotations?.italic) {
                content = `<em>${content}</em>`;
            }
            if (annotations?.strikethrough) {
                content = `<s>${content}</s>`;
            }
            if (annotations?.underline) {
                content = `<u>${content}</u>`;
            }

            const href = rt.text?.link?.url ?? rt.href;
            if (href) {
                const safe = sanitizeUrl(href);
                if (safe) {
                    content = `<a href="${escapeHtml(safe)}" rel="noopener noreferrer">${content}</a>`;
                }
            }

            return content;
        })
        .join("");
}

/**
 * Render a single Notion block to safe HTML.
 * Returns null for unsupported blocks (caller decides whether to warn).
 */
export function renderBlock(block: NotionBlock, id?: string, levelOffset = 0): string | null {
    const data = block as unknown as Record<string, unknown>;
    const type = block.type;

    switch (type) {
        case "paragraph": {
            const content = renderRichText(
                (data.paragraph as { rich_text: NotionRichText[] })?.rich_text ?? []
            );
            return content ? `<p>${content}</p>` : null;
        }
        case "heading_1": {
            const content = renderRichText(
                (data.heading_1 as { rich_text: NotionRichText[] })?.rich_text ?? []
            );
            const level = 1 + levelOffset;
            return content
                ? `<h${level}${id ? ` id="${escapeHtml(id)}"` : ""}>${content}</h${level}>`
                : null;
        }
        case "heading_2": {
            const content = renderRichText(
                (data.heading_2 as { rich_text: NotionRichText[] })?.rich_text ?? []
            );
            const level = 2 + levelOffset;
            return content
                ? `<h${level}${id ? ` id="${escapeHtml(id)}"` : ""}>${content}</h${level}>`
                : null;
        }
        case "heading_3": {
            const content = renderRichText(
                (data.heading_3 as { rich_text: NotionRichText[] })?.rich_text ?? []
            );
            const level = 3 + levelOffset;
            return content
                ? `<h${level}${id ? ` id="${escapeHtml(id)}"` : ""}>${content}</h${level}>`
                : null;
        }
        case "bulleted_list_item": {
            const content = renderRichText(
                (data.bulleted_list_item as { rich_text: NotionRichText[] })?.rich_text ?? []
            );
            return content ? `<li>${content}</li>` : null;
        }
        case "numbered_list_item": {
            const content = renderRichText(
                (data.numbered_list_item as { rich_text: NotionRichText[] })?.rich_text ?? []
            );
            return content ? `<li>${content}</li>` : null;
        }
        case "to_do": {
            const todo = data.to_do as { rich_text: NotionRichText[]; checked: boolean };
            const content = renderRichText(todo.rich_text ?? []);
            const checked = todo.checked ? " checked" : "";
            return content
                ? `<label class="todo"><input type="checkbox"${checked} disabled> ${content}</label>`
                : null;
        }
        case "toggle": {
            const toggle = data.toggle as { rich_text: NotionRichText[] };
            const content = renderRichText(toggle.rich_text ?? []);
            return content ? `<details><summary>${content}</summary></details>` : null;
        }
        case "quote": {
            const content = renderRichText(
                (data.quote as { rich_text: NotionRichText[] })?.rich_text ?? []
            );
            return content ? `<blockquote>${content}</blockquote>` : null;
        }
        case "callout": {
            const callout = data.callout as {
                rich_text: NotionRichText[];
                icon?: { emoji?: string };
            };
            const content = renderRichText(callout.rich_text ?? []);
            return content ? `<div class="callout">${content}</div>` : null;
        }
        case "divider":
            return `<hr>`;
        case "code": {
            const code = data.code as {
                rich_text: NotionRichText[];
                language: string;
            };
            const content = (code.rich_text ?? []).map((t) => t.plain_text).join("");
            const lang = escapeHtml(code.language || "plaintext");
            return `<pre><code class="language-${lang}">${escapeHtml(content)}</code></pre>`;
        }
        case "image": {
            const image = data.image as {
                type: string;
                external?: { url: string };
                file?: { url: string };
                caption?: NotionRichText[];
            };
            const url = image.type === "external" ? image.external?.url : image.file?.url;
            if (!url) return null;
            const safe = sanitizeUrl(url);
            if (!safe) return null;
            const caption = renderRichText(image.caption ?? []);
            return `<figure><img src="${escapeHtml(safe)}" alt="${escapeHtml((image.caption ?? []).map((c) => c.plain_text).join("") || "Notion image")}" loading="lazy">${caption ? `<figcaption>${caption}</figcaption>` : ""}</figure>`;
        }
        case "video": {
            const video = data.video as {
                type: string;
                external?: { url: string };
                file?: { url: string };
                caption?: NotionRichText[];
            };
            const url = video.type === "external" ? video.external?.url : video.file?.url;
            if (!url) return null;
            const safe = sanitizeUrl(url);
            if (!safe) return null;
            return `<video src="${escapeHtml(safe)}" controls preload="metadata"></video>`;
        }
        case "bookmark": {
            const bookmark = data.bookmark as { url: string; caption?: NotionRichText[] };
            if (!bookmark.url) return null;
            const safe = sanitizeUrl(bookmark.url);
            if (!safe) return null;
            const caption = renderRichText(bookmark.caption ?? []);
            return `<a href="${escapeHtml(safe)}" class="bookmark" rel="noopener noreferrer">${caption || escapeHtml(safe)}</a>`;
        }
        case "child_page": {
            const child = data.child_page as { title: string };
            return `<p class="child-page">→ ${escapeHtml(child.title || "Untitled")}</p>`;
        }
        case "table": {
            const table = data.table as {
                table_width: number;
                has_column_header: boolean;
                has_row_header: boolean;
            };
            return `<div class="table-wrapper" data-width="${table.table_width}"></div>`;
        }
        case "table_row": {
            const row = data.table_row as { cells: NotionRichText[][] };
            const cells = (row.cells ?? [])
                .map((cell) => `<td>${renderRichText(cell)}</td>`)
                .join("");
            return `<tr>${cells}</tr>`;
        }
        case "equation": {
            const eq = data.equation as { expression: string };
            return `<div class="equation"><code>${escapeHtml(eq.expression || "")}</code></div>`;
        }
        default:
            return null;
    }
}

interface HeadingDetails {
    block: NotionBlock;
    id: string;
    level: number;
    text: string;
}

function isHeading(block: NotionBlock): boolean {
    return block.type === "heading_1" || block.type === "heading_2" || block.type === "heading_3";
}

function headingText(block: NotionBlock): string {
    const data = block as unknown as Record<string, unknown>;
    const richText = (data[block.type] as { rich_text: NotionRichText[] })?.rich_text ?? [];
    return richText.map((item) => item.plain_text || item.text?.content || "").join("");
}

function slugifyHeading(text: string): string {
    return text
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");
}

function collectHeadings(blocks: NotionBlock[], levelOffset: number): HeadingDetails[] {
    const used = new Set<string>();
    const headings: HeadingDetails[] = [];

    for (const block of blocks) {
        if (!isHeading(block)) continue;
        const text = headingText(block);
        const base = slugifyHeading(text) || `section-${headings.length + 1}`;
        let id = base;
        let suffix = 2;
        while (used.has(id)) {
            id = `${base}-${suffix}`;
            suffix += 1;
        }
        used.add(id);
        headings.push({
            block,
            id,
            level: parseInt(block.type.split("_")[1], 10) + levelOffset,
            text,
        });
    }

    return headings;
}

export function renderBlocks(blocks: NotionBlock[], levelOffset = 0): string {
    const parts: string[] = [];
    const headingIds = new Map(
        collectHeadings(blocks, levelOffset).map((heading) => [heading.block.id, heading.id])
    );
    let listBuffer: string[] = [];
    let listType: "ul" | "ol" | null = null;

    function flushList() {
        if (listBuffer.length > 0 && listType) {
            parts.push(`<${listType}>${listBuffer.join("")}</${listType}>`);
            listBuffer = [];
            listType = null;
        }
    }

    for (const block of blocks) {
        const type = block.type;

        if (type === "bulleted_list_item" || type === "numbered_list_item") {
            const desiredType = type === "bulleted_list_item" ? "ul" : "ol";
            if (listType !== desiredType) {
                flushList();
                listType = desiredType;
            }
            const html = renderBlock(block);
            if (html) listBuffer.push(html);
            continue;
        }

        flushList();
        const html = isHeading(block)
            ? renderBlock(block, headingIds.get(block.id), levelOffset)
            : renderBlock(block);
        if (html) {
            parts.push(html);
        }
    }

    flushList();
    return parts.join("\n");
}

export function extractHeadings(
    blocks: NotionBlock[],
    levelOffset = 0
): Array<{ id: string; level: number; text: string }> {
    return collectHeadings(blocks, levelOffset).map(({ id, level, text }) => ({ id, level, text }));
}
