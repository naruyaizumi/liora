import MiniSearch from "minisearch";
import type { SearchResult } from "minisearch";
import { normalizeSearchText, resolveSearchIntent, searchTokens } from "./intents.js";
import type { IntelligentSearchResponse, RankedSearchResult, SearchDocument } from "./types.js";

const stopWords = new Set([
    "a",
    "an",
    "and",
    "are",
    "about",
    "can",
    "do",
    "does",
    "for",
    "how",
    "i",
    "in",
    "is",
    "me",
    "of",
    "on",
    "or",
    "show",
    "tell",
    "the",
    "to",
    "was",
    "where",
    "what",
    "with",
    "you",
]);
const termAliases: Record<string, string> = {
    indices: "index",
    indexes: "index",
    matrices: "matrix",
    statuses: "status",
    aliases: "alias",
    branches: "branch",
    releases: "release",
    issues: "issue",
    plugins: "plugin",
    events: "event",
    commands: "command",
    permissions: "permission",
    configurations: "configuration",
    environments: "environment",
    variables: "variable",
    activities: "activity",
    queries: "query",
};

export function normalizeTerm(term: string): string {
    const normalized = normalizeSearchText(term);
    return Object.hasOwn(termAliases, normalized) ? termAliases[normalized] : normalized;
}

export function tokenizeText(value: string): string[] {
    const tokens = searchTokens(value);
    const normalized = tokens.flatMap((token) => {
        const parts = token.split(/[.-]/).filter(Boolean);
        return [token, ...parts];
    });
    return [...new Set(normalized.map(normalizeTerm).filter(Boolean))];
}

function queryTerms(value: string): string[] {
    return [
        ...new Set(tokenizeText(value).filter((term) => !stopWords.has(term) && term.length > 1)),
    ];
}

export function levenshtein(a: string, b: string): number {
    if (a.length > 64 || b.length > 64) return Number.POSITIVE_INFINITY;
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 1; i <= a.length; i += 1) {
        const current = [i];
        for (let j = 1; j <= b.length; j += 1) {
            current[j] = Math.min(
                current[j - 1] + 1,
                previous[j] + 1,
                previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
            );
        }
        previous = current;
    }
    return previous[b.length];
}

function fuzzyMatch(query: string, candidate: string): boolean {
    if (query.length < 4 || Math.abs(query.length - candidate.length) > 2) return false;
    const threshold = query.length >= 8 ? 2 : 1;
    return levenshtein(query, candidate) <= threshold;
}

export function includesPhrase(value: string, phrase: string): boolean {
    const valueTokens = searchTokens(value).map(normalizeSearchText);
    const phraseTokens = searchTokens(phrase).map(normalizeSearchText);
    if (!phraseTokens.length || phraseTokens.length > valueTokens.length) return false;
    return valueTokens.some((_, index) =>
        phraseTokens.every((token, offset) => valueTokens[index + offset] === token)
    );
}

export function rankSearchResult(
    document: SearchDocument,
    result: SearchResult,
    terms: string[],
    phrase: string
): RankedSearchResult {
    const title = normalizeSearchText(document.title);
    const titleTokens = tokenizeText(document.title);
    const headingTokens = tokenizeText(document.headings);
    const keywordTokens = tokenizeText(document.keywords);
    const descriptionTokens = tokenizeText(document.description);
    const contentTokens = tokenizeText(document.content);
    const exactTitle = title === phrase;
    const exactPhrase =
        includesPhrase(document.title, phrase) ||
        includesPhrase(document.headings, phrase) ||
        includesPhrase(document.description, phrase) ||
        includesPhrase(document.content, phrase);
    let score = result.score;
    let exactMatches = 0;
    let fuzzy = false;
    const matchedTerms = new Set(result.terms);

    if (exactTitle) score += 1000;
    if (includesPhrase(document.title, phrase)) score += 500;
    else if (includesPhrase(document.headings, phrase)) score += 350;
    if (includesPhrase(document.description, phrase)) score += 200;
    if (includesPhrase(document.content, phrase)) score += 100;

    terms.forEach((term) => {
        const titleExact = titleTokens.includes(term);
        const headingExact = headingTokens.includes(term);
        const keywordExact = keywordTokens.includes(term);
        const descriptionExact = descriptionTokens.includes(term);
        const contentExact = contentTokens.includes(term);
        if (titleExact || headingExact || keywordExact || descriptionExact || contentExact)
            exactMatches += 1;
        if (titleExact) score += 180;
        if (headingExact) score += 120;
        if (keywordExact) score += 100;
        if (descriptionExact) score += 70;
        if (contentExact) score += 25;
        if (titleExact || headingExact || keywordExact || descriptionExact || contentExact)
            matchedTerms.add(term);

        const titlePrefix =
            !titleExact && titleTokens.some((candidate) => candidate.startsWith(term));
        const headingPrefix =
            !headingExact && headingTokens.some((candidate) => candidate.startsWith(term));
        const keywordPrefix =
            !keywordExact && keywordTokens.some((candidate) => candidate.startsWith(term));
        const contentPrefix =
            !contentExact && contentTokens.some((candidate) => candidate.startsWith(term));
        if (titlePrefix) score += 70;
        if (headingPrefix) score += 45;
        if (keywordPrefix) score += 35;
        if (contentPrefix) score += 5;
        if (titlePrefix || headingPrefix || keywordPrefix || contentPrefix) matchedTerms.add(term);

        if (
            !titleExact &&
            !headingExact &&
            !keywordExact &&
            !descriptionExact &&
            !contentExact &&
            !titlePrefix &&
            !headingPrefix &&
            !keywordPrefix &&
            !contentPrefix
        ) {
            const candidates = [
                ...titleTokens,
                ...headingTokens,
                ...keywordTokens,
                ...descriptionTokens,
                ...contentTokens,
            ];
            if (candidates.some((candidate) => fuzzyMatch(term, candidate))) {
                fuzzy = true;
                matchedTerms.add(term);
                score += titleTokens.some((candidate) => fuzzyMatch(term, candidate)) ? 12 : 5;
            }
        }
    });

    const coverage = terms.length ? exactMatches / terms.length : 0;
    score *= 0.75 + coverage * 0.25;
    if (terms.length && exactMatches === 0 && fuzzy) score *= 0.35;
    return {
        document,
        score,
        matchedTerms: [...matchedTerms],
        exactTitle,
        exactPhrase,
        fuzzy: fuzzy && exactMatches === 0,
    };
}

export class IntelligentSearch {
    private readonly miniSearch: MiniSearch<SearchDocument>;
    private readonly documents = new Map<string, SearchDocument>();

    constructor(documents: SearchDocument[]) {
        this.miniSearch = new MiniSearch<SearchDocument>({
            idField: "id",
            fields: ["title", "headings", "description", "keywords", "content", "category"],
            storeFields: [
                "url",
                "title",
                "description",
                "headings",
                "keywords",
                "category",
                "content",
                "parentTitle",
            ],
            tokenize: tokenizeText,
            processTerm: normalizeTerm,
            searchOptions: {
                boost: {
                    title: 12,
                    headings: 8,
                    keywords: 6,
                    description: 4,
                    category: 2,
                    content: 1,
                },
                weights: { fuzzy: 0.2, prefix: 0.55 },
                combineWith: "OR",
            },
        });
        documents.forEach((document) => {
            this.documents.set(document.id, document);
            this.miniSearch.add(document);
        });
    }

    search(query: string, category = "All"): IntelligentSearchResponse {
        const intent = resolveSearchIntent(query);
        const effectiveQuery = query;
        const terms = queryTerms(effectiveQuery);
        const phrase = normalizeSearchText(effectiveQuery);
        if (!terms.length) return { intent, effectiveQuery, results: [] };
        const raw = this.miniSearch.search(terms.join(" "), {
            prefix: (term) => term.length >= 2,
            fuzzy: (term) => (term.length >= 4 ? 0.18 : 0),
            maxFuzzy: 2,
            filter: (result) => category === "All" || result.category === category,
        });
        const results = raw
            .map((result) => {
                const document = this.documents.get(String(result.id));
                return document ? rankSearchResult(document, result, terms, phrase) : null;
            })
            .filter((result): result is RankedSearchResult => result !== null)
            .sort((a, b) => b.score - a.score || a.document.title.localeCompare(b.document.title));
        return { intent, effectiveQuery, results };
    }

    suggest(query: string, category = "All"): string[] {
        if (query.trim().length < 2) return [];
        return this.miniSearch
            .autoSuggest(query, {
                fuzzy: 0.18,
                prefix: true,
                filter: (result) => category === "All" || result.category === category,
            })
            .slice(0, 6)
            .map((item) => item.suggestion);
    }
}
