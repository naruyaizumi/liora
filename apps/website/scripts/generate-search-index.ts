import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import * as cheerio from "cheerio";
import type { Cheerio, CheerioAPI } from "cheerio";
import { searchCategories } from "../src/lib/search/categories.js";
import type { SearchCategory } from "../src/lib/search/categories.js";
import type { SearchDocument, SearchIndexFile } from "../src/lib/search/types.js";

type Element = ReturnType<CheerioAPI>[number];

const websiteRoot = fileURLToPath(new URL("../", import.meta.url));
const routeKeywords: Record<string, string> = {
    "/": "liora automation whatsapp open source ecosystem plugins website",
    "/docs": "documentation docs guides installation plugins api troubleshooting",
    "/docs/installation":
        "install installation setup env environment configuration variables bun runtime requirements pairing",
    "/docs/plugins":
        "plugin plugins create handler command event events lifecycle cleanup permissions example",
    "/docs/api": "api internal contract store database sqlite plugin lifecycle network media",
    "/docs/troubleshooting":
        "troubleshoot troubleshooting database startup pairing configuration errors",
    "/product":
        "whatsapp messaging groups media conversion integrations plugins calls experimental",
    "/activity":
        "github commits releases pull requests issues contributors workflows branches tags activity",
    "/playground": "canvas pixel dithering palette sprite playground code simulation",
    "/engineering": "architecture engineering security performance testing compatibility",
    "/ecosystem": "ecosystem components integrations contribution polyglot",
    "/project": "project philosophy roadmap releases contributors license open source",
    "/development": "development setup contribute testing conventions pull requests",
    "/operations": "operations releases dependencies ci cd versioning",
    "/governance": "governance ownership permissions artificial intelligence humans",
};

function cleanText(value: string): string {
    return value.replace(/\s+/g, " ").trim();
}

async function collectHtmlFiles(directory: string): Promise<string[]> {
    const entries = await readdir(directory, { withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) files.push(...(await collectHtmlFiles(path)));
        else if (entry.isFile() && entry.name.endsWith(".html")) files.push(path);
    }
    return files;
}

function routeFromFile(dist: string, file: string): string | null {
    const path = relative(dist, file).split(sep).join("/");
    if (
        path === "404.html" ||
        path.startsWith("api/") ||
        path.startsWith("data/") ||
        path.startsWith("pagefind/") ||
        path.startsWith("search/")
    )
        return null;
    let route: string;
    if (path === "index.html") route = "/";
    else if (path.endsWith("/index.html")) route = `/${path.slice(0, -"index.html".length)}`;
    else if (path.endsWith(".html")) route = `/${path.slice(0, -".html".length)}`;
    else return null;
    return route === "/" ? route : route.replace(/\/+$/, "");
}

function contentRoot($: CheerioAPI): Cheerio<Element> {
    const root = $("main[data-pagefind-body]").first().length
        ? $("main[data-pagefind-body]").first()
        : $(".docs-body[data-pagefind-body]").first().length
          ? $(".docs-body[data-pagefind-body]").first()
          : $("main").first().length
            ? $("main").first()
            : $("article").first();
    const clone = root.clone();
    clone
        .find("script, style, noscript, svg, nav, footer, form, button, [data-pagefind-ignore]")
        .remove();
    clone.find("p, h1, h2, h3, h4, h5, h6, li, pre, blockquote, tr").each((_, element) => {
        $(element).append(" ");
    });
    return clone;
}

function siblingContent($: CheerioAPI, element: Element): string {
    const heading = $(element);
    const tag = heading.prop("tagName")?.toLowerCase() ?? "h2";
    const level = Number(tag.slice(1)) || 2;
    const parts = [heading.text()];
    let sibling = heading.next();
    while (sibling.length) {
        const siblingTag = sibling.prop("tagName")?.toLowerCase() ?? "";
        if (/^h[1-6]$/.test(siblingTag) && Number(siblingTag.slice(1)) <= level) break;
        parts.push(sibling.text());
        sibling = sibling.next();
    }
    const text = cleanText(parts.join(" "));
    return text.length < 120 ? cleanText(heading.parent().text()) : text;
}

function categoryFor($: CheerioAPI, route: string): SearchCategory {
    const value = $('meta[name="liora:category"]').attr("content") ?? "";
    if (searchCategories.includes(value as SearchCategory)) return value as SearchCategory;
    if (route.startsWith("/docs")) return "Documentation";
    if (route.startsWith("/product")) return "Product";
    if (route.startsWith("/activity")) return "Activity";
    if (route.startsWith("/playground")) return "Playground";
    if (route.startsWith("/ecosystem")) return "Ecosystem";
    if (
        route.startsWith("/engineering") ||
        route.startsWith("/development") ||
        route.startsWith("/operations")
    )
        return "Engineering";
    return "Project";
}

function documentFor(
    id: string,
    url: string,
    title: string,
    description: string,
    headings: string,
    keywords: string,
    category: SearchCategory,
    content: string,
    parentTitle?: string
): SearchDocument | null {
    const normalizedContent = cleanText(content);
    const normalizedTitle = cleanText(title);
    if (!normalizedTitle || !normalizedContent || !url.startsWith("/") || url.startsWith("//"))
        return null;
    return {
        id,
        url,
        title: normalizedTitle.slice(0, 300),
        description: cleanText(description).slice(0, 1000),
        headings: cleanText(headings).slice(0, 2000),
        keywords: cleanText(keywords).slice(0, 2000),
        category,
        content: normalizedContent.slice(0, 40_000),
        ...(parentTitle ? { parentTitle: cleanText(parentTitle).slice(0, 300) } : {}),
    };
}

export async function generateSearchIndex(
    dist = join(websiteRoot, "dist")
): Promise<{ pages: number; documents: number; bytes: number }> {
    const files = await collectHtmlFiles(dist);
    const documents: SearchDocument[] = [];
    let pages = 0;

    for (const file of files) {
        const route = routeFromFile(dist, file);
        if (!route) continue;
        const html = await readFile(file, "utf8");
        const $ = cheerio.load(html);
        if ($('meta[name="robots"]').attr("content")?.includes("noindex")) continue;
        const category = categoryFor($, route);
        const description =
            $('meta[name="description"]').attr("content") ??
            $("meta[property='og:description']").attr("content") ??
            "";
        const pageTitle = cleanText(
            $("h1").first().text() ||
                $("title")
                    .first()
                    .text()
                    .replace(/\s*[·|-]\s*Liora.*$/, "")
        );
        const root = contentRoot($);
        const content = cleanText(root.text());
        const headings = root
            .find("h1, h2, h3, h4, h5, h6")
            .map((_, element) => cleanText($(element).text()))
            .get()
            .filter(Boolean)
            .join(" ");
        const keywords = `${routeKeywords[route] ?? ""} ${$('meta[name="keywords"]').attr("content") ?? ""} ${category}`;
        const page = documentFor(
            `page:${route}`,
            route,
            pageTitle,
            description,
            headings,
            keywords,
            category,
            content
        );
        if (!page) continue;
        pages += 1;
        documents.push(page);

        const sections = root
            .find("section[id]")
            .filter((_, element) => $(element).parents("section[id]").length === 0);
        sections.each((_, element) => {
            const section = $(element);
            const id = section.attr("id");
            if (!id) return;
            const title = cleanText(
                section.attr("data-pagefind-title") ?? section.find("h1, h2, h3").first().text()
            );
            const sectionContent = cleanText(section.text());
            if (sectionContent.length < 80) return;
            const document = documentFor(
                `section:${route}#${id}`,
                `${route}#${id}`,
                title,
                description,
                title,
                keywords,
                category,
                sectionContent.slice(0, 20_000),
                pageTitle
            );
            if (document) documents.push(document);
        });

        const headingsWithIds = root
            .find("h2[id], h3[id]")
            .filter((_, element) => $(element).closest("section[id]").length === 0);
        headingsWithIds.each((_, element) => {
            const heading = $(element);
            const id = heading.attr("id");
            if (!id) return;
            const title = cleanText(heading.attr("data-pagefind-title") ?? heading.text());
            const sectionContent = siblingContent($, element);
            if (sectionContent.length < 80) return;
            const document = documentFor(
                `section:${route}#${id}`,
                `${route}#${id}`,
                title,
                description,
                title,
                keywords,
                category,
                sectionContent.slice(0, 20_000),
                pageTitle
            );
            if (document) documents.push(document);
        });
    }

    const ids = new Set<string>();
    documents.forEach((document) => {
        if (ids.has(document.id)) throw new Error(`Duplicate search document ID: ${document.id}`);
        ids.add(document.id);
    });
    documents.sort((a, b) => a.url.localeCompare(b.url) || a.id.localeCompare(b.id));
    const index: SearchIndexFile = { version: 1, generatedAt: new Date().toISOString(), documents };
    const output = JSON.stringify(index);
    const outputDirectory = join(dist, "search");
    await mkdir(outputDirectory, { recursive: true });
    await writeFile(join(outputDirectory, "index.json"), output);
    return { pages, documents: documents.length, bytes: output.length };
}

if (import.meta.main) {
    const result = await generateSearchIndex();
    console.log(
        `Generated ${result.documents} search documents from ${result.pages} pages (${result.bytes} bytes)`
    );
}
