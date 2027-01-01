import { defineConfig } from "astro/config";
import { sitemapIntegration } from "./src/integrations/sitemap.js";

export default defineConfig({
    output: "static",
    site: process.env.PUBLIC_SITE_URL || "https://liora-4vv.pages.dev",
    integrations: [sitemapIntegration()],
    build: {
        format: "directory",
    },
    vite: {
        build: {
            assetsInlineLimit: 0,
        },
    },
});
