import { describe, expect, it } from "bun:test";
import {
    IntelligentSearch,
    includesPhrase,
    levenshtein,
    tokenizeText,
} from "../src/lib/search/engine.js";
import { resolveSearchIntent } from "../src/lib/search/intents.js";
import { createSearchExcerpt, getHighlightSegments } from "../src/lib/search/highlight.js";
import type { SearchDocument } from "../src/lib/search/types.js";

function document(
    id: string,
    title: string,
    url: string,
    category: SearchDocument["category"],
    content: string,
    keywords = "",
    parentTitle?: string
): SearchDocument {
    return {
        id,
        title,
        url,
        category,
        content,
        keywords,
        description: `${title} guidance`,
        headings: title,
        ...(parentTitle ? { parentTitle } : {}),
    };
}

const documents = [
    document(
        "env",
        "Configuration",
        "/docs/installation#configuration",
        "Documentation",
        "Environment configuration uses the private .env file. Review OWNERS, PAIRING_NUMBER, PAIRING_CODE, SELF, and LOG_LEVEL variables before starting the bot.",
        "env environment configuration variables installation",
        "Bot installation & configuration"
    ),
    document(
        "incidental",
        "Development conventions",
        "/development",
        "Engineering",
        "A preventative review can mention env as an incidental sequence inside another paragraph, but this page does not explain environment configuration.",
        "development conventions testing"
    ),
    document(
        "install",
        "Manual installation",
        "/docs/installation#manual",
        "Documentation",
        "Install Bun, clone the Liora repository, and run bun install --frozen-lockfile. Start the bot from the repository root.",
        "install installation setup getting started",
        "Bot installation & configuration"
    ),
    document(
        "plugin",
        "Plugin handler contract",
        "/docs/plugins#contract",
        "Documentation",
        "Create a plugin with a handler, help command names, and tags. The internal contract defines cleanup and permissions.",
        "plugin create handler command contract example",
        "Plugin development"
    ),
    document(
        "plugin-fuzzy",
        "Pluggin field notes",
        "/project#notes",
        "Project",
        "Historical notes with a deliberate typo but no handler contract.",
        "notes"
    ),
    document(
        "product-plugin",
        "Plugin extensibility",
        "/product#extensibility",
        "Product",
        "Plugins extend messaging commands through the internal handler contract.",
        "plugin extensibility integrations"
    ),
    document(
        "events",
        "Plugin events and lifecycle",
        "/docs/plugins#events",
        "Documentation",
        "The event system emits messages.upsert and defines init, cleanup, and reload behavior.",
        "event events system lifecycle messages.upsert cleanup",
        "Plugin development"
    ),
    document(
        "database",
        "Database safety",
        "/docs/troubleshooting#database",
        "Documentation",
        "Database and SQLite store configuration requires a backup before deletion or migration.",
        "database sqlite store configuration safety",
        "Troubleshooting"
    ),
    document(
        "release",
        "Releases and repository activity",
        "/activity#releases",
        "Activity",
        "Inspect the latest release timeline, tags, assets, and retrieval timestamp from GitHub.",
        "release latest repository activity"
    ),
    document(
        "phrase",
        "Pixel dithering laboratory",
        "/playground#dithering",
        "Playground",
        "Ordered pixel dithering maps color ramps onto a limited palette.",
        "pixel dithering palette"
    ),
    document(
        "phrase-body",
        "Graphics notes",
        "/engineering#graphics",
        "Engineering",
        "This separate article also contains the exact phrase pixel dithering in its body.",
        "graphics"
    ),
];

const search = new IntelligentSearch(documents);

describe("intelligent search ranking", () => {
    it("indexes constructor and preserves the terms in an intent query", () => {
        const engine = new IntelligentSearch([
            document(
                "contract",
                "Handler contract",
                "/docs/plugins#contract",
                "Documentation",
                "Plugin command example."
            ),
            document(
                "permissions",
                "Plugin permissions",
                "/docs/plugins#permissions",
                "Documentation",
                "Constructor permissions."
            ),
        ]);
        expect(engine.suggest("constructor")).toContain("constructor");
        expect(engine.search("constructor").results[0]?.document.id).toBe("permissions");
        const response = engine.search("plugin permissions");
        expect(response.intent?.id).toBe("plugin");
        expect(response.results[0]?.document.id).toBe("permissions");
        expect(engine.search("Handler contract").results[0]?.document.id).toBe("contract");
    });

    it("prioritizes environment configuration over incidental env substrings", () => {
        const response = search.search("env");
        expect(response.intent?.id).toBe("environment");
        expect(response.results[0]?.document.id).toBe("env");
        expect(response.results[0]?.document.url).toBe("/docs/installation#configuration");
        expect(
            response.results.find((result) => result.document.id === "incidental")?.score ?? 0
        ).toBeLessThan(response.results[0].score);
    });

    it("supports prefix matching for incomplete installation terms", () => {
        const response = search.search("instal");
        expect(response.results[0]?.document.id).toBe("install");
        expect(response.results[0]?.matchedTerms).toContain("instal");
    });

    it("tolerates plugin typos without letting fuzzy matches beat exact matches", () => {
        const typo = search.search("plugun");
        expect(typo.results.some((result) => result.document.id === "plugin")).toBe(true);
        expect(typo.results[0]?.fuzzy).toBe(true);
        const exact = search.search("plugin");
        expect(exact.results[0]?.document.id).toBe("plugin");
        expect(exact.results[0]?.fuzzy).toBe(false);
        expect(exact.results[0].score).toBeGreaterThan(
            exact.results.find((result) => result.document.id === "plugin-fuzzy")?.score ?? 0
        );
    });

    it("boosts exact token-bounded phrases in titles", () => {
        const response = search.search("pixel dithering");
        expect(response.results[0]?.document.id).toBe("phrase");
        expect(response.results[0]?.exactPhrase).toBe(true);
        expect(response.results[0].score).toBeGreaterThan(
            response.results.find((result) => result.document.id === "phrase-body")?.score ?? 0
        );
        expect(search.search("dither").results[0]?.exactPhrase).toBe(false);
    });

    it("filters categories without losing anchored section URLs", () => {
        const response = search.search("plugin", "Product");
        expect(response.results.length).toBeGreaterThan(0);
        expect(response.results.every((result) => result.document.category === "Product")).toBe(
            true
        );
        expect(search.search("env").results[0]?.document.url).toContain("#configuration");
    });

    it("returns no results for stop-word-only queries", () => {
        expect(search.search("how do I").results).toEqual([]);
    });
});

describe("search intents and tokens", () => {
    it.each([
        ["How do I install Liora?", "installation"],
        ["Where is the environment configuration?", "environment"],
        ["How do I create a plugin?", "plugin"],
        ["How does the event system work?", "events"],
        ["Show me the latest release.", "release"],
        ["How do I configure the database?", "database"],
    ])("maps %s to %s", (query, id) => {
        expect(resolveSearchIntent(query)?.id).toBe(id);
    });

    it("normalizes technical plurals without aggressive stemming", () => {
        expect(tokenizeText("Plugins events configurations")).toEqual(
            expect.arrayContaining(["plugin", "event", "configuration"])
        );
        expect(levenshtein("plugi", "plugin")).toBe(1);
        expect(includesPhrase("environment", "env")).toBe(false);
        expect(includesPhrase("Environment configuration", "environment configuration")).toBe(true);
    });
});

describe("safe search presentation", () => {
    it("preserves source text and does not highlight incidental substrings", () => {
        const source = "<img> preventative env configuration";
        const segments = getHighlightSegments(source, ["env"]);
        expect(segments.map((segment) => segment.text).join("")).toBe(source);
        expect(
            segments.filter((segment) => segment.matched).map((segment) => segment.text)
        ).toEqual(["env"]);
    });

    it("creates bounded excerpts around a matched term", () => {
        const excerpt = createSearchExcerpt(
            `${"a".repeat(200)} database configuration ${"b".repeat(200)}`,
            "Fallback",
            ["database"],
            80
        );
        expect(excerpt.length).toBeLessThanOrEqual(84);
        expect(excerpt).toContain("database configuration");
        expect(createSearchExcerpt("No match", "Fallback description", ["database"])).toBe(
            "Fallback description"
        );
    });
});
