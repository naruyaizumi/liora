import type { APIRoute } from "astro";
import { documentationPages } from "../lib/navigation.js";

export const GET: APIRoute = ({ site }) => {
    const baseUrl = (site ?? new URL("https://liora-4vv.pages.dev")).href.replace(/\/+$/, "");
    const links = documentationPages
        .filter(
            (page, index, all) =>
                all.findIndex((candidate) => candidate.href === page.href) === index
        )
        .map((page) => `- [${page.title}](${new URL(page.href, `${baseUrl}/`).href})`)
        .join("\n");
    const body = `# Liora\n\n> Liora is an evolving open-source technology ecosystem with independent applications, shared engineering infrastructure, and component-specific implementations. This file indexes the public documentation; it does not imply AI search visibility.\n\n## Documentation\n${links}\n\n## Source\n- [Liora repository](https://github.com/naruyaizumi/liora)\n`;
    return new Response(body, {
        headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
};
