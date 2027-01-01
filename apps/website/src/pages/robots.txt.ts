import type { APIRoute } from "astro";

export const GET: APIRoute = ({ site }) => {
    const baseUrl = (site ?? new URL("https://liora-4vv.pages.dev")).href.replace(/\/+$/, "");
    const body = `User-agent: *\nAllow: /\n\nSitemap: ${baseUrl}/sitemap-index.xml\n`;
    return new Response(body, {
        headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
};
