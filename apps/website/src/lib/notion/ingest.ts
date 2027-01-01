import type { NotionClient } from "./client.js";
import type { NotionBlock, NotionPage, NotionPageNode } from "./types.js";

function extractTitle(page: NotionPage): string {
    const props = page.properties;
    for (const key of Object.keys(props)) {
        const prop = props[key] as { type?: string; title?: Array<{ plain_text: string }> };
        if (prop.type === "title" && Array.isArray(prop.title)) {
            return prop.title.map((t) => t.plain_text).join("");
        }
    }
    return "Untitled";
}

function slugify(text: string): string {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");
}

export interface IngestOptions {
    maxDepth?: number;
    logger?: {
        info: (msg: string) => void;
        warn: (msg: string) => void;
        error: (msg: string) => void;
    };
}

export async function ingestNotionContent(
    client: NotionClient,
    options: IngestOptions = {}
): Promise<NotionPageNode[]> {
    const maxDepth = options.maxDepth ?? 10;
    const logger = options.logger ?? console;
    const rootPageId = client.getRootPageId();

    logger.info(`Starting Notion ingestion from root page ${rootPageId}`);

    async function buildNode(
        page: NotionPage,
        depth: number,
        parentPath: string
    ): Promise<NotionPageNode | null> {
        if (page.archived || page.in_trash) {
            return null;
        }
        if (depth > maxDepth) {
            logger.warn(`Max depth ${maxDepth} reached at page ${page.id}, skipping`);
            return null;
        }

        const title = extractTitle(page);
        const slug = slugify(title) || page.id.slice(0, 8);
        const path = parentPath ? `${parentPath}/${slug}` : slug;

        logger.info(`Ingesting page "${title}" (depth ${depth}, path: /${path})`);

        let blocks: NotionBlock[] = [];
        try {
            const result = await client.getBlockChildren(page.id);
            blocks = result.results;
        } catch (err) {
            logger.warn(`Could not fetch blocks for page ${page.id}: ${err}`);
        }

        const node: NotionPageNode = {
            page,
            title,
            slug,
            depth,
            parentSlug: parentPath || null,
            children: [],
            blocks,
            path,
        };

        if (depth < maxDepth) {
            try {
                const childPages = await client.getChildPages(page.id);
                for (const childPage of childPages) {
                    const childNode = await buildNode(childPage, depth + 1, path);
                    if (childNode) {
                        node.children.push(childNode);
                    }
                }
            } catch (err) {
                logger.warn(`Could not fetch child pages for ${page.id}: ${err}`);
            }
        }

        return node;
    }

    try {
        const rootPage = await client.getPage(rootPageId);
        const rootNode = await buildNode(rootPage, 0, "");
        return rootNode ? [rootNode] : [];
    } catch (err) {
        logger.error(`Failed to fetch root page ${rootPageId}: ${err}`);
        throw err;
    }
}

export function flattenPages(nodes: NotionPageNode[]): NotionPageNode[] {
    const result: NotionPageNode[] = [];
    function walk(node: NotionPageNode) {
        result.push(node);
        for (const child of node.children) {
            walk(child);
        }
    }
    for (const node of nodes) {
        walk(node);
    }
    return result;
}

export function buildRouteMap(nodes: NotionPageNode[]): Map<string, NotionPageNode> {
    const map = new Map<string, NotionPageNode>();
    for (const node of flattenPages(nodes)) {
        map.set(`/${node.path}`, node);
        map.set(`/${node.path}/`, node);
    }
    return map;
}

export function buildNavigationTree(nodes: NotionPageNode[]): unknown {
    return nodes.map((node) => ({
        title: node.title,
        path: `/${node.path}`,
        slug: node.slug,
        children: buildNavigationTree(node.children),
    }));
}
