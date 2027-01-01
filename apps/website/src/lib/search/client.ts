import { IntelligentSearch } from "./engine.js";
import { searchCategories } from "./categories.js";
import type { SearchCategory } from "./categories.js";
import { appendHighlightedText, createSearchExcerpt } from "./highlight.js";
import type {
    IntelligentSearchResponse,
    RankedSearchResult,
    SearchDocument,
    SearchIndexFile,
    SearchIntent,
} from "./types.js";

const recentKey = "liora-search-recent-v1";
const maximumResults = 30;

function required<T extends Element>(root: ParentNode, selector: string): T {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Search interface is missing ${selector}`);
    return element;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function isSearchDocument(value: unknown): value is SearchDocument {
    if (!isRecord(value)) return false;
    const strings = [
        value.id,
        value.url,
        value.title,
        value.description,
        value.headings,
        value.keywords,
        value.content,
    ];
    return (
        strings.every((field) => typeof field === "string") &&
        typeof value.url === "string" &&
        value.url.startsWith("/") &&
        !value.url.startsWith("//") &&
        typeof value.category === "string" &&
        searchCategories.includes(value.category as SearchCategory) &&
        (value.parentTitle === undefined || typeof value.parentTitle === "string")
    );
}

function parseIndex(value: unknown): SearchIndexFile {
    if (
        !isRecord(value) ||
        value.version !== 1 ||
        typeof value.generatedAt !== "string" ||
        !Array.isArray(value.documents) ||
        !value.documents.every(isSearchDocument)
    ) {
        throw new Error("The search index has an unsupported format.");
    }
    return { version: 1, generatedAt: value.generatedAt, documents: value.documents };
}

function readRecent(): string[] {
    try {
        const value: unknown = JSON.parse(localStorage.getItem(recentKey) ?? "[]");
        if (!Array.isArray(value)) return [];
        return [
            ...new Set(
                value.filter(
                    (item): item is string =>
                        typeof item === "string" && item.trim().length > 0 && item.length <= 120
                )
            ),
        ].slice(0, 6);
    } catch {
        return [];
    }
}

export function initializeSearchInterface(root: HTMLElement): void {
    const form = required<HTMLFormElement>(root, "[data-search-form]");
    const input = required<HTMLInputElement>(root, "[data-search-input]");
    const status = required<HTMLElement>(root, "[data-search-status]");
    const results = required<HTMLOListElement>(root, "[data-search-results]");
    const empty = required<HTMLElement>(root, "[data-search-empty]");
    const noResults = required<HTMLElement>(root, "[data-search-no-results]");
    const error = required<HTMLElement>(root, "[data-search-error]");
    const retry = required<HTMLButtonElement>(root, "[data-search-retry]");
    const intentCard = required<HTMLElement>(root, "[data-search-intent]");
    const intentTitle = required<HTMLElement>(root, "[data-search-intent-title]");
    const intentDescription = required<HTMLElement>(root, "[data-search-intent-description]");
    const intentLink = required<HTMLAnchorElement>(root, "[data-search-intent-link]");
    const suggestionList = required<HTMLUListElement>(root, "[data-search-suggestions]");
    const recentList = required<HTMLElement>(root, "[data-search-recent]");
    const recentEmpty = required<HTMLElement>(root, "[data-search-recent-empty]");
    const clearRecent = required<HTMLButtonElement>(root, "[data-search-clear-recent]");
    const indexMeta = required<HTMLElement>(root, "[data-search-index-meta]");
    const categoryInputs = [
        ...root.querySelectorAll<HTMLInputElement>("input[name='search-category']"),
    ];

    let engine: IntelligentSearch | null = null;
    let currentResults: RankedSearchResult[] = [];
    let suggestions: string[] = [];
    let activeSuggestion = -1;
    let loading = true;

    const selectedCategory = (): string =>
        categoryInputs.find((category) => category.checked)?.value ?? "All";

    const updateUrl = (query: string, category: string) => {
        const url = new URL(window.location.href);
        if (query) url.searchParams.set("q", query);
        else url.searchParams.delete("q");
        if (category === "All") url.searchParams.delete("category");
        else url.searchParams.set("category", category);
        window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    };

    const hideSuggestions = () => {
        suggestions = [];
        activeSuggestion = -1;
        suggestionList.replaceChildren();
        suggestionList.hidden = true;
        input.setAttribute("aria-expanded", "false");
        input.removeAttribute("aria-activedescendant");
    };

    const setActiveSuggestion = (index: number) => {
        if (!suggestions.length) return;
        activeSuggestion = (index + suggestions.length) % suggestions.length;
        [...suggestionList.children].forEach((item, itemIndex) => {
            const selected = itemIndex === activeSuggestion;
            item.setAttribute("aria-selected", String(selected));
            item.classList.toggle("is-active", selected);
        });
        input.setAttribute("aria-activedescendant", `search-suggestion-${activeSuggestion}`);
    };

    const chooseSuggestion = (value: string) => {
        input.value = value;
        hideSuggestions();
        performSearch(true);
        input.focus();
    };

    const renderSuggestions = () => {
        if (!engine || input.value.trim().length < 2) {
            hideSuggestions();
            return;
        }
        suggestions = engine.suggest(input.value.trim(), selectedCategory());
        activeSuggestion = -1;
        suggestionList.replaceChildren();
        suggestions.forEach((suggestion, index) => {
            const item = document.createElement("li");
            item.id = `search-suggestion-${index}`;
            item.dataset.suggestion = suggestion;
            item.setAttribute("role", "option");
            item.setAttribute("aria-selected", "false");
            item.textContent = suggestion;
            suggestionList.append(item);
        });
        suggestionList.hidden = suggestions.length === 0;
        input.setAttribute("aria-expanded", String(suggestions.length > 0));
        input.removeAttribute("aria-activedescendant");
    };

    const renderRecent = () => {
        const recent = readRecent();
        recentList.replaceChildren();
        recentEmpty.hidden = recent.length > 0;
        clearRecent.hidden = recent.length === 0;
        recent.forEach((query) => {
            const item = document.createElement("li");
            const button = document.createElement("button");
            button.type = "button";
            button.dataset.recentQuery = query;
            button.textContent = query;
            item.append(button);
            recentList.append(item);
        });
    };

    const saveRecent = (query: string) => {
        const recent = [query, ...readRecent().filter((item) => item !== query)].slice(0, 6);
        try {
            localStorage.setItem(recentKey, JSON.stringify(recent));
        } catch {
            return;
        }
        renderRecent();
    };

    const renderIntent = (intent: SearchIntent | null) => {
        intentCard.hidden = !intent;
        if (!intent) return;
        intentTitle.textContent = intent.label;
        intentDescription.textContent = intent.description;
        intentLink.href = intent.href;
        intentLink.textContent = `Open ${intent.label.toLocaleLowerCase()}`;
    };

    const createResult = (result: RankedSearchResult): HTMLLIElement => {
        const { document: documentData, matchedTerms } = result;
        const item = document.createElement("li");
        item.className = "search-result-item";
        const article = document.createElement("article");
        article.className = "search-result-card";

        const meta = document.createElement("div");
        meta.className = "search-result-meta";
        const category = document.createElement("span");
        category.className = "pixel-label";
        category.textContent = documentData.category;
        meta.append(category);
        if (documentData.parentTitle) {
            const parent = document.createElement("span");
            parent.textContent = documentData.parentTitle;
            meta.append(parent);
        }

        const title = document.createElement("h3");
        const link = document.createElement("a");
        link.href = documentData.url;
        link.dataset.resultLink = "";
        appendHighlightedText(link, documentData.title, matchedTerms);
        title.append(link);

        const flags = document.createElement("div");
        flags.className = "search-result-flags";
        if (result.exactTitle) {
            const badge = document.createElement("span");
            badge.textContent = "Exact title";
            flags.append(badge);
        }
        if (result.exactPhrase) {
            const badge = document.createElement("span");
            badge.textContent = "Exact phrase";
            flags.append(badge);
        }
        if (result.fuzzy) {
            const badge = document.createElement("span");
            badge.textContent = "Fuzzy match";
            flags.append(badge);
        }

        const description = document.createElement("p");
        description.className = "search-result-description";
        appendHighlightedText(description, documentData.description, matchedTerms);
        const excerpt = document.createElement("p");
        excerpt.className = "search-result-excerpt";
        appendHighlightedText(
            excerpt,
            createSearchExcerpt(documentData.content, documentData.description, matchedTerms),
            matchedTerms
        );
        const path = document.createElement("p");
        path.className = "search-result-path";
        path.textContent = documentData.url;

        article.append(meta, title, flags, description, excerpt, path);
        item.append(article);
        return item;
    };

    const renderResponse = (query: string, response: IntelligentSearchResponse) => {
        currentResults = response.results.slice(0, maximumResults);
        renderIntent(response.intent);
        results.replaceChildren(...currentResults.map(createResult));
        empty.hidden = true;
        error.hidden = true;
        noResults.hidden = currentResults.length > 0;
        results.hidden = currentResults.length === 0;
        const total = response.results.length;
        const intentNote = response.intent ? ` Intent: ${response.intent.label}.` : "";
        status.textContent = total
            ? `${total} ranked ${total === 1 ? "result" : "results"} for “${query}”.${total > maximumResults ? ` Showing the first ${maximumResults}.` : ""}${intentNote}`
            : `No results for “${query}”.${intentNote}`;
    };

    function performSearch(save: boolean, updateHistory = true) {
        const query = input.value.trim();
        const category = selectedCategory();
        hideSuggestions();
        if (!engine) {
            status.textContent = loading
                ? "Loading the search index…"
                : "The search index is unavailable. Use Retry or browse the documentation.";
            if (updateHistory) updateUrl(query, category);
            return;
        }
        if (!query) {
            currentResults = [];
            results.replaceChildren();
            results.hidden = true;
            empty.hidden = false;
            noResults.hidden = true;
            error.hidden = true;
            renderIntent(null);
            status.textContent = "Enter a question, feature, or technical term.";
            if (updateHistory) updateUrl("", category);
            return;
        }
        const response = engine.search(query, category);
        renderResponse(query, response);
        if (save) saveRecent(query);
        if (updateHistory) updateUrl(query, category);
    }

    const applyLocation = () => {
        const url = new URL(window.location.href);
        const query = url.searchParams.get("q") ?? "";
        const category = url.searchParams.get("category") ?? "All";
        input.value = query.slice(0, 200);
        categoryInputs.forEach((item) => {
            item.checked = item.value === category || (category === "All" && item.value === "All");
        });
        if (!categoryInputs.some((item) => item.checked)) categoryInputs[0].checked = true;
        performSearch(false, false);
    };

    const loadIndex = async () => {
        loading = true;
        error.hidden = true;
        retry.hidden = true;
        status.textContent = "Loading the ranked search index…";
        try {
            const response = await fetch("/search/index.json", {
                headers: { Accept: "application/json" },
            });
            if (!response.ok)
                throw new Error(`Search index request failed with ${response.status}.`);
            const index = parseIndex(await response.json());
            engine = new IntelligentSearch(index.documents);
            const generated = new Date(index.generatedAt);
            indexMeta.textContent = `${index.documents.length} indexed sections · generated ${Number.isNaN(generated.getTime()) ? "at an unknown time" : generated.toLocaleString()}`;
            loading = false;
            performSearch(false, false);
        } catch (cause) {
            loading = false;
            engine = null;
            empty.hidden = true;
            results.hidden = true;
            noResults.hidden = true;
            error.hidden = false;
            retry.hidden = false;
            indexMeta.textContent = "Index unavailable";
            status.textContent =
                cause instanceof Error ? cause.message : "The search index could not be loaded.";
        }
    };

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        performSearch(true);
    });
    input.addEventListener("input", renderSuggestions);
    input.addEventListener("keydown", (event) => {
        if (event.key === "ArrowDown") {
            if (suggestions.length) {
                event.preventDefault();
                setActiveSuggestion(activeSuggestion + 1);
            } else if (currentResults.length) {
                event.preventDefault();
                results.querySelector<HTMLAnchorElement>("[data-result-link]")?.focus();
            }
        } else if (event.key === "ArrowUp" && suggestions.length) {
            event.preventDefault();
            setActiveSuggestion(
                activeSuggestion < 0 ? suggestions.length - 1 : activeSuggestion - 1
            );
        } else if (
            event.key === "Enter" &&
            activeSuggestion >= 0 &&
            suggestions[activeSuggestion]
        ) {
            event.preventDefault();
            chooseSuggestion(suggestions[activeSuggestion]);
        } else if (event.key === "Escape") {
            hideSuggestions();
        }
    });
    suggestionList.addEventListener("click", (event) => {
        const target =
            event.target instanceof Element
                ? event.target.closest<HTMLElement>("[data-suggestion]")
                : null;
        if (target?.dataset.suggestion) chooseSuggestion(target.dataset.suggestion);
    });
    suggestionList.addEventListener("mousemove", (event) => {
        const target =
            event.target instanceof Element
                ? event.target.closest<HTMLElement>("[data-suggestion]")
                : null;
        if (!target) return;
        const index = [...suggestionList.children].indexOf(target);
        if (index >= 0) setActiveSuggestion(index);
    });
    categoryInputs.forEach((category) =>
        category.addEventListener("change", () => {
            renderSuggestions();
            if (input.value.trim()) performSearch(false);
            else updateUrl("", selectedCategory());
        })
    );
    root.querySelectorAll<HTMLButtonElement>("[data-intent-query]").forEach((button) => {
        button.addEventListener("click", () => {
            input.value = button.dataset.intentQuery ?? "";
            categoryInputs.forEach((category) => {
                category.checked = category.value === "All";
            });
            performSearch(true);
            input.focus();
        });
    });
    recentList.addEventListener("click", (event) => {
        const target =
            event.target instanceof Element
                ? event.target.closest<HTMLButtonElement>("[data-recent-query]")
                : null;
        if (!target?.dataset.recentQuery) return;
        input.value = target.dataset.recentQuery;
        performSearch(true);
        input.focus();
    });
    clearRecent.addEventListener("click", () => {
        try {
            localStorage.removeItem(recentKey);
        } catch {
            return;
        }
        renderRecent();
    });
    results.addEventListener("keydown", (event) => {
        const target = event.target instanceof HTMLAnchorElement ? event.target : null;
        if (!target?.matches("[data-result-link]")) return;
        const links = [...results.querySelectorAll<HTMLAnchorElement>("[data-result-link]")];
        const index = links.indexOf(target);
        if (event.key === "ArrowDown" && index < links.length - 1) {
            event.preventDefault();
            links[index + 1].focus();
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            if (index > 0) links[index - 1].focus();
            else input.focus();
        } else if (event.key === "Escape") {
            event.preventDefault();
            input.focus();
        }
    });
    retry.addEventListener("click", () => {
        void loadIndex();
    });
    window.addEventListener("popstate", applyLocation);
    document.addEventListener("click", (event) => {
        if (
            event.target instanceof Node &&
            !form.contains(event.target) &&
            !suggestionList.contains(event.target)
        )
            hideSuggestions();
    });

    renderRecent();
    applyLocation();
    void loadIndex();
}
