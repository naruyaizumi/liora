/**
 * Notion API types — subset covering the block types we render.
 * Based on the official Notion API (version 2022-06-28).
 */

export interface NotionRichText {
    type: "text" | "mention" | "equation";
    text?: {
        content: string;
        link?: { url: string } | null;
    };
    href?: string | null;
    annotations?: {
        bold?: boolean;
        italic?: boolean;
        strikethrough?: boolean;
        underline?: boolean;
        code?: boolean;
        color?: string;
    };
    plain_text: string;
}

export interface NotionBlock {
    id: string;
    type: string;
    has_children?: boolean;
    created_time?: string;
    last_edited_time?: string;
    [key: string]: unknown;
}

export interface NotionPage {
    id: string;
    object: "page";
    created_time: string;
    last_edited_time: string;
    created_by: { object: "user"; id: string };
    last_edited_by: { object: "user"; id: string };
    cover?: { type: string; [key: string]: unknown } | null;
    icon?: { type: string; [key: string]: unknown } | null;
    parent:
        | { type: "page_id"; page_id: string }
        | { type: "database_id"; database_id: string }
        | { type: "block_id"; block_id: string };
    archived: boolean;
    in_trash: boolean;
    properties: Record<string, unknown>;
    url: string;
}

export interface NotionBlockChildrenResponse {
    object: "list";
    results: NotionBlock[];
    next_cursor: string | null;
    has_more: boolean;
}

export interface NotionPageChildrenResponse {
    object: "list";
    results: NotionPage[];
    next_cursor: string | null;
    has_more: boolean;
}

export interface NotionError {
    object: "error";
    status: number;
    code: string;
    message: string;
}

export interface NotionPageNode {
    page: NotionPage;
    title: string;
    slug: string;
    depth: number;
    parentSlug: string | null;
    children: NotionPageNode[];
    blocks: NotionBlock[];
    path: string;
}
