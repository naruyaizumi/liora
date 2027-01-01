import type { SearchIntent } from "./types.js";

export const searchIntents: SearchIntent[] = [
    {
        id: "release",
        label: "Latest release and repository activity",
        description: "Open the release timeline and its retrieval timestamp.",
        href: "/activity#releases",
        query: "latest release repository activity",
        category: "Activity",
    },
    {
        id: "environment",
        label: "Environment configuration",
        description: "Jump to environment loading and the variable reference.",
        href: "/docs/installation#configuration",
        query: "env environment configuration variables",
        category: "Documentation",
    },
    {
        id: "installation",
        label: "Install and start Liora",
        description: "Open requirements, manual installation, and first-run steps.",
        href: "/docs/installation#manual",
        query: "install installation setup getting started",
        category: "Documentation",
    },
    {
        id: "plugin",
        label: "Create a plugin",
        description: "Open the handler contract, metadata, and a source-aligned example.",
        href: "/docs/plugins#contract",
        query: "plugin create handler command contract example",
        category: "Documentation",
    },
    {
        id: "events",
        label: "Event system and lifecycle",
        description: "Open event hooks, init, cleanup, and reload behavior.",
        href: "/docs/plugins#events",
        query: "event events system lifecycle messages.upsert cleanup",
        category: "Documentation",
    },
    {
        id: "database",
        label: "Database configuration and safety",
        description: "Open store lifecycle and database safety guidance.",
        href: "/docs/troubleshooting#database",
        query: "database sqlite store configuration safety",
        category: "Documentation",
    },
];

const intentTerms: Record<string, string[]> = {
    release: ["release", "releases", "latest", "changelog", "version"],
    environment: ["env", "environment", "configuration", "configure", "variable", "variables"],
    installation: ["install", "installation", "setup", "started", "requirements"],
    plugin: ["plugin", "plugins", "handler", "command", "extension"],
    events: ["event", "events", "lifecycle", "messages.upsert", "cleanup", "reload"],
    database: ["database", "sqlite", "store", "storage"],
};

export function normalizeSearchText(value: string): string {
    return value
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
}

export function searchTokens(value: string): string[] {
    return normalizeSearchText(value).match(/[\p{L}\p{N}_]+(?:[.-][\p{L}\p{N}_]+)*/gu) ?? [];
}

export function resolveSearchIntent(query: string): SearchIntent | null {
    const tokens = new Set(searchTokens(query));
    const phrase = normalizeSearchText(query);
    if (/\b(latest|newest)\b/.test(phrase) && tokens.has("release")) return searchIntents[0];
    for (const id of ["plugin", "events", "database", "installation", "environment"]) {
        const intent = searchIntents.find((candidate) => candidate.id === id);
        const terms = intentTerms[id] ?? [];
        if (intent && terms.some((term) => tokens.has(term))) return intent;
    }
    return null;
}
