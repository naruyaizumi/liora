import { writeFile } from "node:fs/promises";
import type { AstroIntegration } from "astro";

/**
 * Minimal sitemap integration that generates sitemap-index.xml
 * from the static build output.
 */
export function sitemapIntegration(): AstroIntegration {
    return {
        name: "liora-sitemap",
        hooks: {
            "astro:build:done": async ({ dir }) => {
                const baseUrl = process.env.PUBLIC_SITE_URL || "https://liora.pages.dev";
                const pages = [
                    { path: "/", priority: "1.0" },
                    { path: "/engineering", priority: "0.8" },
                    { path: "/development", priority: "0.8" },
                    { path: "/operations", priority: "0.8" },
                    { path: "/governance", priority: "0.8" },
                ].map((p) => ({
                    loc: `${baseUrl}${p.path}`,
                    changefreq: "weekly",
                    priority: p.priority,
                }));

                const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages
    .map(
        (p) => `  <url>
    <loc>${p.loc}</loc>
    <changefreq>${p.changefreq}</changefreq>
    <priority>${p.priority}</priority>
  </url>`
    )
    .join("\n")}
</urlset>`;

                const index = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>${baseUrl}/sitemap.xml</loc>
  </sitemap>
</sitemapindex>`;

                await writeFile(new URL("sitemap.xml", dir), sitemap);
                await writeFile(new URL("sitemap-index.xml", dir), index);
            },
        },
    };
}
