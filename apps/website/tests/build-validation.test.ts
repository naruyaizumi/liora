import { expect, it } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { site } from "../astro.config.mjs";
import { validateBuild } from "../scripts/validate-build.js";

it("checks absolute site images and allows repeated metadata across different routes", async () => {
    const dist = await mkdtemp(join(tmpdir(), "liora-build-validation-"));
    const origin = new URL(site).origin;
    try {
        const routes = ["/first/", "/second/"];
        for (const route of routes) {
            await mkdir(join(dist, route));
            await writeFile(
                join(dist, route, "index.html"),
                `<title>Setup</title>
                <meta name="description" content="Setup instructions">
                <link rel="canonical" href="${origin}${route}">
                <meta property="og:title" content="Setup">
                <meta property="og:description" content="Setup instructions">
                <meta property="og:image" content="${origin}/og-image.png">
                <meta name="twitter:card" content="summary">
                <meta name="twitter:image" content="https://external.test/image.png">
                <main><h1>Setup</h1></main>`
            );
        }
        await writeFile(
            join(dist, "sitemap.xml"),
            `<urlset>${routes.map((route) => `<url><loc>${origin}${route}</loc></url>`).join("")}</urlset>`
        );
        await expect(validateBuild(dist)).rejects.toThrow("og-image.png");
        await writeFile(join(dist, "og-image.png"), "");
        await expect(validateBuild(dist)).resolves.toMatchObject({ pages: 2, sitemapUrls: 2 });
    } finally {
        await rm(dist, { recursive: true, force: true });
    }
});
