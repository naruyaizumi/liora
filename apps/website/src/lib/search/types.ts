import type { SearchCategory } from "./categories.js";

export interface SearchDocument {
    id: string;
    url: string;
    title: string;
    description: string;
    headings: string;
    keywords: string;
    category: SearchCategory;
    content: string;
    parentTitle?: string;
}

export interface SearchIndexFile {
    version: 1;
    generatedAt: string;
    documents: SearchDocument[];
}

export interface SearchIntent {
    id: string;
    label: string;
    description: string;
    href: string;
    query: string;
    category: SearchCategory;
}

export interface RankedSearchResult {
    document: SearchDocument;
    score: number;
    matchedTerms: string[];
    exactTitle: boolean;
    exactPhrase: boolean;
    fuzzy: boolean;
}

export interface IntelligentSearchResponse {
    intent: SearchIntent | null;
    effectiveQuery: string;
    results: RankedSearchResult[];
}
