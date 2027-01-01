import { readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { relative, sep } from "node:path";
import type { AstroIntegration } from "astro";

async function collectHtmlFiles(directory: URL): Promise<string[]> {
    const entries = await readdir(directory, { withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
        const path = new URL(`${entry.name}${entry.isDirectory() ? "/" : ""}`, directory);
        if (entry.isDirectory()) files.push(...(await collectHtmlFiles(path)));
        else if (entry.isFile() && entry.name.endsWith(".html")) files.push(fileURLToPath(path));
    }
    return files;
}

function routeFromFile(directory: URL, file: string): string | null {
    const path = relative(fileURLToPath(directory), file).split(sep).join("/");
    if (path === "404.html") return null;
    if (path === "index.html") return "/";
    if (path.endsWith("/index.html")) return `/${path.slice(0, -"index.html".length)}`;
    if (path.endsWith(".html")) return `/${path.slice(0, -".html".length)}`;
    return null;
}

function escapeXml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

export function sitemapIntegration(): AstroIntegration {
    return {
        name: "liora-sitemap",
        hooks: {
            "astro:build:done": async ({ dir }) => {
                const baseUrl = (
                    process.env.PUBLIC_SITE_URL || "https://liora-4vv.pages.dev"
                ).replace(/\/+$/, "");
                const files = await collectHtmlFiles(dir);
                const routes = files
                    .map((file) => routeFromFile(dir, file))
                    .filter((route): route is string => Boolean(route))
                    .sort();
                const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes.map((route) => `  <url><loc>${escapeXml(`${baseUrl}${route}`)}</loc></url>`).join("\n")}
</urlset>`;
                const index = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>${escapeXml(`${baseUrl}/sitemap.xml`)}</loc></sitemap>
</sitemapindex>`;

                await writeFile(new URL("sitemap.xml", dir), sitemap);
                await writeFile(new URL("sitemap-index.xml", dir), index);
            },
        },
    };
}
