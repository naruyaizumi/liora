import { levenshtein, normalizeTerm } from "./engine.js";
import { searchTokens } from "./intents.js";

export interface HighlightSegment {
    text: string;
    matched: boolean;
}

export function getHighlightSegments(value: string, matchedTerms: string[]): HighlightSegment[] {
    const terms = new Set(matchedTerms.map(normalizeTerm).filter((term) => term.length > 1));
    if (!terms.size || !value) return [{ text: value, matched: false }];
    const segments: HighlightSegment[] = [];
    const pattern = /[\p{L}\p{N}_]+(?:[.-][\p{L}\p{N}_]+)*/gu;
    let cursor = 0;
    for (const match of value.matchAll(pattern)) {
        const index = match.index;
        const token = match[0];
        if (index > cursor) segments.push({ text: value.slice(cursor, index), matched: false });
        const candidates = [token, ...token.split(/[.-]/)].map(normalizeTerm);
        const matched = candidates.some((candidate) =>
            [...terms].some(
                (term) =>
                    candidate === term ||
                    (term.length >= 2 && candidate.startsWith(term)) ||
                    (term.length >= 4 &&
                        Math.abs(term.length - candidate.length) <= 2 &&
                        levenshtein(term, candidate) <= 1)
            )
        );
        segments.push({ text: token, matched });
        cursor = index + token.length;
    }
    if (cursor < value.length) segments.push({ text: value.slice(cursor), matched: false });
    return segments.length ? segments : [{ text: value, matched: false }];
}

export function appendHighlightedText(
    element: HTMLElement,
    value: string,
    matchedTerms: string[]
): void {
    const segments = getHighlightSegments(value, matchedTerms);
    segments.forEach((segment) => {
        if (!segment.matched) {
            element.append(document.createTextNode(segment.text));
            return;
        }
        const mark = document.createElement("mark");
        mark.textContent = segment.text;
        element.append(mark);
    });
}

export function createSearchExcerpt(
    content: string,
    description: string,
    matchedTerms: string[],
    maximumLength = 260
): string {
    const normalizedContent = content.toLocaleLowerCase();
    const indexes = matchedTerms
        .map((term) => normalizedContent.indexOf(term.toLocaleLowerCase()))
        .filter((index) => index >= 0);
    const firstIndex = indexes.length ? Math.min(...indexes) : -1;
    if (firstIndex < 0) return description.slice(0, maximumLength);
    const start = Math.max(0, firstIndex - Math.floor(maximumLength * 0.3));
    const end = Math.min(content.length, start + maximumLength);
    return `${start > 0 ? "…" : ""}${content.slice(start, end).trim()}${end < content.length ? "…" : ""}`;
}

export function getSuggestionTerms(value: string): string[] {
    return [
        ...new Set(
            searchTokens(value)
                .map(normalizeTerm)
                .filter((term) => term.length > 1)
        ),
    ];
}
