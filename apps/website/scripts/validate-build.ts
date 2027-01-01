import { readdir, readFile, stat } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import * as cheerio from "cheerio";
import type { CheerioAPI } from "cheerio";
import { site } from "../astro.config.mjs";

const websiteRoot = fileURLToPath(new URL("../", import.meta.url));
const localOrigin = new URL(site).origin;

async function collectFiles(directory: string): Promise<string[]> {
    const entries = await readdir(directory, { withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) files.push(...(await collectFiles(path)));
        else if (entry.isFile()) files.push(path);
    }
    return files;
}

async function exists(path: string): Promise<boolean> {
    try {
        return (await stat(path)).isFile();
    } catch {
        return false;
    }
}

interface LocalTarget {
    file: string;
    hash: string;
}

async function resolveLocalTarget(
    dist: string,
    value: string,
    currentFile: string,
    allowAnyOrigin = false
): Promise<LocalTarget | null> {
    if (
        !value ||
        value.startsWith("data:") ||
        value.startsWith("mailto:") ||
        value.startsWith("tel:")
    )
        return null;
    const currentPath = relative(dist, currentFile).split(/[\\/]/).join("/");
    const currentRoute =
        currentPath === "index.html"
            ? "/"
            : currentPath.endsWith("/index.html")
              ? `/${currentPath.slice(0, -"index.html".length)}`
              : `/${currentPath.slice(0, -".html".length)}`;
    const url = new URL(value, new URL(currentRoute, localOrigin));
    if (
        (!allowAnyOrigin && url.origin !== localOrigin) ||
        !["http:", "https:"].includes(url.protocol)
    )
        return null;
    let pathname: string;
    try {
        pathname = decodeURIComponent(url.pathname);
    } catch {
        throw new Error(`Invalid encoded path: ${value}`);
    }
    let file = join(dist, pathname.replace(/^\/+/, ""));
    const relativePath = relative(dist, file);
    if (relativePath.startsWith("..") || relativePath.includes("\0"))
        throw new Error(`Path escapes the build: ${value}`);
    if (pathname.endsWith("/")) file = join(file, "index.html");
    else if (!extname(file)) {
        if (await exists(`${file}.html`)) file = `${file}.html`;
        else file = join(file, "index.html");
    }
    return { file, hash: decodeURIComponent(url.hash.slice(1)) };
}

export async function validateBuild(
    dist = join(websiteRoot, "dist")
): Promise<{ pages: number; references: number; anchors: number; sitemapUrls: number }> {
    const files = await collectFiles(dist);
    const htmlFiles = files.filter((file) => file.endsWith(".html"));
    const errors: string[] = [];
    const titles = new Map<string, string>();
    const descriptions = new Map<string, string>();
    const indexableRoutes = new Set<string>();
    let references = 0;
    let anchors = 0;
    const documents = new Map<string, CheerioAPI>();

    const documentFor = async (file: string) => {
        const cached = documents.get(file);
        if (cached) return cached;
        const document = cheerio.load(await readFile(file, "utf8"));
        documents.set(file, document);
        return document;
    };

    for (const file of htmlFiles) {
        const $ = await documentFor(file);
        const page = relative(dist, file).split("\\").join("/");
        const title = $("title").first().text().trim();
        const description = $('meta[name="description"]').attr("content")?.trim() ?? "";
        const robots = $('meta[name="robots"]').attr("content") ?? "";
        if (!title) errors.push(`${page}: missing title`);
        if (!description) errors.push(`${page}: missing meta description`);
        if (!$('link[rel="canonical"]').attr("href")) errors.push(`${page}: missing canonical URL`);
        if (!$('meta[property="og:title"]').attr("content"))
            errors.push(`${page}: missing Open Graph title`);
        if (!$('meta[property="og:description"]').attr("content"))
            errors.push(`${page}: missing Open Graph description`);
        if (!$('meta[property="og:image"]').attr("content"))
            errors.push(`${page}: missing Open Graph image`);
        if (!$('meta[name="twitter:card"]').attr("content"))
            errors.push(`${page}: missing Twitter card`);
        if (!$("main").length) errors.push(`${page}: missing main landmark`);
        if (!$("h1").length) errors.push(`${page}: missing H1`);
        if (!robots.includes("noindex")) {
            if (titles.has(title))
                console.warn(`${page}: duplicate title also used by ${titles.get(title)}`);
            else titles.set(title, page);
            if (descriptions.has(description))
                console.warn(
                    `${page}: duplicate description also used by ${descriptions.get(description)}`
                );
            else descriptions.set(description, page);
            const route =
                page === "index.html"
                    ? "/"
                    : page.endsWith("/index.html")
                      ? `/${page.slice(0, -"index.html".length)}`
                      : `/${page.slice(0, -".html".length)}`;
            indexableRoutes.add(route.replace(/\/+$/, "") || "/");
        }

        const referencesToCheck = $(
            "a[href], link[href], img[src], script[src], image[href], form[action]"
        )
            .map((_, element) => {
                const item = $(element);
                return item.attr("href") ?? item.attr("src") ?? item.attr("action") ?? "";
            })
            .get()
            .filter(Boolean);
        referencesToCheck.push(
            ...$("meta[property='og:image'], meta[name='twitter:image']")
                .map((_, element) => $(element).attr("content") ?? "")
                .get()
                .filter(Boolean)
        );
        for (const reference of referencesToCheck) {
            let target: LocalTarget | null;
            try {
                target = await resolveLocalTarget(dist, reference, file);
            } catch (cause) {
                errors.push(
                    `${page}: ${cause instanceof Error ? cause.message : "Invalid local reference"}`
                );
                continue;
            }
            if (!target) continue;
            references += 1;
            if (!(await exists(target.file))) {
                errors.push(`${page}: broken local reference ${reference}`);
                continue;
            }
            if (target.hash && target.file.endsWith(".html")) {
                anchors += 1;
                const targetDocument = await documentFor(target.file);
                const matchingId = targetDocument("[id]").filter(
                    (_, element) => targetDocument(element).attr("id") === target.hash
                );
                if (!matchingId.length) errors.push(`${page}: broken anchor ${reference}`);
            }
        }
    }

    const sitemapPath = join(dist, "sitemap.xml");
    let sitemapUrls = 0;
    if (!(await exists(sitemapPath))) {
        errors.push("sitemap.xml: missing");
    } else {
        const $ = cheerio.load(await readFile(sitemapPath, "utf8"), { xmlMode: true });
        const locations = $("loc")
            .map((_, element) => $(element).text().trim())
            .get()
            .filter(Boolean);
        const sitemapRoutes = new Set<string>();
        for (const location of locations) {
            sitemapUrls += 1;
            const target = await resolveLocalTarget(dist, location, join(dist, "index.html"), true);
            if (!target || !(await exists(target.file))) {
                errors.push(`sitemap.xml: broken target ${location}`);
                continue;
            }
            const url = new URL(location);
            sitemapRoutes.add(url.pathname.replace(/\/+$/, "") || "/");
        }
        for (const route of indexableRoutes) {
            if (!sitemapRoutes.has(route))
                errors.push(`sitemap.xml: missing indexable route ${route}`);
        }
        for (const route of sitemapRoutes) {
            if (!indexableRoutes.has(route))
                errors.push(`sitemap.xml: route is not indexable HTML ${route}`);
        }
    }

    if (errors.length)
        throw new Error(
            `Build validation failed with ${errors.length} issue(s):\n${errors
                .slice(0, 80)
                .map((error) => `- ${error}`)
                .join("\n")}`
        );
    return { pages: htmlFiles.length, references, anchors, sitemapUrls };
}

if (import.meta.main) {
    const result = await validateBuild();
    console.log(
        `Validated ${result.pages} HTML pages, ${result.references} local references, ${result.anchors} anchors, and ${result.sitemapUrls} sitemap URLs`
    );
}
