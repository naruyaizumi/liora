import type { APIRoute } from "astro";
import { documentationPages } from "../lib/navigation.js";

export const GET: APIRoute = ({ site }) => {
    const baseUrl = (site ?? new URL("https://liora-4vv.pages.dev")).href.replace(/\/+$/, "");
    const publicPages = [
        { title: "Home", href: "/" },
        { title: "Repository activity", href: "/activity" },
        { title: "Developer playground", href: "/playground" },
        { title: "Intelligent search", href: "/search" },
        ...documentationPages,
    ];
    const links = publicPages
        .filter(
            (page, index, all) =>
                all.findIndex((candidate) => candidate.href === page.href) === index
        )
        .map((page) => `- [${page.title}](${new URL(page.href, `${baseUrl}/`).href})`)
        .join("\n");
    const body = `# Liora\n\n> Where Automation Evolves. Liora is an evolving open-source automation ecosystem with an extensible WhatsApp bot, independent components, and source-aligned documentation. This file indexes public pages; it does not imply AI search visibility or production readiness.\n\n## Public pages\n${links}\n\n## Source\n- [Liora repository](https://github.com/naruyaizumi/liora)\n- [Project charter](https://github.com/naruyaizumi/liora/blob/main/PROJECT.md)\n- [Contributing guide](https://github.com/naruyaizumi/liora/blob/main/.github/CONTRIBUTING.md)\n`;
    return new Response(body, {
        headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
};
