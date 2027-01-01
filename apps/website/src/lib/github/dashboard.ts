import { isGithubSnapshot } from "./normalize.js";
import {
    displayFreshness,
    formatDate,
    formatInitials,
    formatNumber,
    githubEndpointAvailable,
    githubFreshnessLabels,
    githubSourceLabels,
    githubSyncModeLabels,
    timestamp,
    weekLink,
} from "./format.js";
import type { GithubSnapshot, PullRequestItem, IssueItem, WorkflowRunItem } from "./types.js";

const svgNamespace = "http://www.w3.org/2000/svg";
const refreshInterval = 300_000;

function element<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    text?: string
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function svgElement<K extends keyof SVGElementTagNameMap>(
    tag: K,
    attributes: Record<string, string> = {},
    text?: string
): SVGElementTagNameMap[K] {
    const node = document.createElementNS(svgNamespace, tag);
    Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, value));
    if (text !== undefined) node.textContent = text;
    return node;
}

function safeGithubUrl(value: string | null | undefined): string | null {
    if (!value) return null;
    try {
        const url = new URL(value);
        return url.protocol === "https:" && url.hostname === "github.com" ? url.href : null;
    } catch {
        return null;
    }
}

export function initGithubDashboard(root: HTMLElement): () => void {
    const initial = root.querySelector("[data-github-initial]")?.textContent;
    if (!initial) return () => undefined;
    let initialSnapshot: GithubSnapshot;
    try {
        const parsed: unknown = JSON.parse(initial);
        if (!isGithubSnapshot(parsed)) return () => undefined;
        initialSnapshot = parsed;
    } catch {
        return () => undefined;
    }

    let snapshot = initialSnapshot;
    let range = 8;
    let feedFilter = "all";
    let refreshTimer = 0;
    let initialTimer = 0;
    let controller: AbortController | null = null;
    let destroyed = false;
    let inView = true;
    let lastAttempt = 0;
    const refreshButton = root.querySelector<HTMLButtonElement>("[data-github-refresh]");
    const refreshStatus = root.querySelector<HTMLElement>("[data-github-refresh-status]");
    const tooltip = root.querySelector<HTMLElement>("[data-chart-tooltip]");

    const setText = (selector: string, value: string) => {
        root.querySelectorAll<HTMLElement>(selector).forEach((node) => {
            node.textContent = value;
        });
    };

    const sourceLabel = () => githubSourceLabels[snapshot.source];
    const syncLabel = () => githubSyncModeLabels[snapshot.syncMode];

    const renderStatus = () => {
        const freshness = displayFreshness(snapshot);
        root.dataset.source = snapshot.source;
        root.dataset.stale = String(freshness === "stale");
        root.dataset.syncMode = snapshot.syncMode;
        setText("[data-github-source]", sourceLabel());
        setText("[data-github-sync-mode]", syncLabel());
        setText(
            "[data-github-generated]",
            `Generated ${formatDate(snapshot.generatedAt, true)} UTC`
        );
        setText(
            "[data-github-synchronized]",
            snapshot.synchronizedAt
                ? `Last successful sync ${formatDate(snapshot.synchronizedAt, true)} UTC`
                : "No successful synchronization timestamp"
        );
        setText("[data-github-freshness]", githubFreshnessLabels[freshness]);
        root.querySelector("[data-github-freshness]")?.classList.toggle(
            "is-stale",
            freshness === "stale"
        );
        const error = root.querySelector<HTMLElement>("[data-github-error]");
        if (error) {
            error.hidden = snapshot.errors.length === 0;
            error.textContent = snapshot.errors.length
                ? `Source notices: ${snapshot.errors.join(" · ")}`
                : "";
        }
        const rate = snapshot.rateLimit;
        setText(
            "[data-github-rate-limit]",
            rate.remaining !== null
                ? `API rate limit: ${formatNumber(rate.remaining)}/${formatNumber(rate.limit)} remaining${rate.reset ? ` · resets ${formatDate(rate.reset, true)} UTC` : ""}`
                : "API rate-limit metadata unavailable"
        );
    };

    const renderOverview = () => {
        const repo = snapshot.repo;
        const endpointAvailable = (key: string) => githubEndpointAvailable(snapshot, key);
        const values: Record<string, number | null | undefined> = {
            stars: repo?.stars,
            forks: repo?.forks,
            watchers: repo?.watchers,
            issues: repo?.openIssues,
            size: repo?.sizeKb,
            contributors: endpointAvailable("contributors") ? snapshot.contributors.length : null,
            branches: endpointAvailable("branches") ? snapshot.branches.length : null,
            workflows: endpointAvailable("workflowRuns") ? snapshot.workflowRuns.length : null,
        };
        Object.entries(values).forEach(([key, value]) =>
            setText(`[data-stat="${key}"]`, formatNumber(value))
        );
        setText("[data-github-branch]", repo?.defaultBranch ?? "Unavailable");
        setText(
            "[data-github-description]",
            repo?.description ??
                "Repository metadata is unavailable in this snapshot. Use the source links below."
        );

        const release = snapshot.releases[0];
        const releaseLink = root.querySelector<HTMLAnchorElement>("[data-latest-release-link]");
        if (releaseLink) {
            const href = safeGithubUrl(release?.url) ?? safeGithubUrl(snapshot.links.releases);
            if (href) releaseLink.href = href;
            releaseLink.textContent = release
                ? `${release.tag} · ${release.name}`
                : "Browse releases";
        }
        setText(
            "[data-latest-release-meta]",
            release
                ? `${formatDate(release.publishedAt)}${release.prerelease ? " · prerelease" : ""} · ${release.assets.length} assets`
                : "No release data in this snapshot"
        );

        const commit = snapshot.latestCommit;
        const commitLink = root.querySelector<HTMLAnchorElement>("[data-latest-commit-link]");
        if (commitLink) {
            const href = safeGithubUrl(commit?.url) ?? safeGithubUrl(snapshot.links.commits);
            if (href) commitLink.href = href;
            commitLink.textContent = commit
                ? `${commit.shortSha} · ${commit.message.split("\n")[0]}`
                : "Browse commits";
        }
        setText(
            "[data-latest-commit-meta]",
            commit
                ? `${formatDate(commit.date, true)} UTC${commit.authorName ? ` · ${commit.authorName}` : ""}`
                : "No commit data in this snapshot"
        );
    };

    const hideTooltip = () => {
        if (tooltip) tooltip.hidden = true;
    };

    const showTooltip = (event: Event, text: string) => {
        const chart = tooltip?.closest(".chart-wrap");
        if (!tooltip || !chart) return;
        const chartRect = chart.getBoundingClientRect();
        const targetRect = (event.currentTarget as Element).getBoundingClientRect();
        const mouse = event as MouseEvent;
        const x = mouse.clientX || targetRect.left + targetRect.width / 2;
        const y = mouse.clientY || targetRect.top;
        tooltip.textContent = text;
        tooltip.hidden = false;
        tooltip.style.left = `${Math.max(8, Math.min(chartRect.width - 220, x - chartRect.left + 12))}px`;
        tooltip.style.top = `${Math.max(8, y - chartRect.top - 42)}px`;
    };

    const renderCommitChart = () => {
        const container = root.querySelector<HTMLElement>("[data-commit-chart]");
        if (!container) return;
        const points =
            range === 0 ? snapshot.commitActivity : snapshot.commitActivity.slice(-range);
        container.replaceChildren();
        hideTooltip();
        root.querySelectorAll<HTMLButtonElement>("[data-activity-range]").forEach((button) => {
            const value =
                button.dataset.activityRange === "all" ? 0 : Number(button.dataset.activityRange);
            button.setAttribute("aria-pressed", String(value === range));
        });
        const table = root.querySelector<HTMLTableSectionElement>("[data-commit-table-body]");
        table?.replaceChildren();
        setText(
            "[data-commit-chart-source]",
            snapshot.commitActivitySource === "github-stats"
                ? "Source: GitHub commit activity statistics"
                : snapshot.commitActivitySource === "bounded-commits"
                  ? "Source: grouped from the latest 100 retrieved commits; not a complete history"
                  : "Source unavailable"
        );
        if (!points.length) {
            container.append(
                element(
                    "p",
                    "chart-empty",
                    "Commit activity is unavailable in this snapshot. Open GitHub commit history for the authoritative record."
                )
            );
            return;
        }
        const maximum = Math.max(...points.map((point) => point.count), 1);
        const svg = svgElement("svg", {
            viewBox: "0 0 720 240",
            role: "group",
            "aria-label": `Interactive commit activity for ${points.length} weeks. Maximum ${maximum} commits in one week.`,
        });
        svg.append(
            svgElement("line", { x1: "32", y1: "200", x2: "688", y2: "200", class: "chart-axis" })
        );
        svg.append(
            svgElement("line", { x1: "32", y1: "28", x2: "32", y2: "200", class: "chart-axis" })
        );
        const slot = 656 / points.length;
        const barWidth = Math.max(3, Math.min(42, slot * 0.68));
        points.forEach((point, index) => {
            const height = Math.max(2, (point.count / maximum) * 160);
            const x = 32 + index * slot + (slot - barWidth) / 2;
            const y = 200 - height;
            const href = safeGithubUrl(weekLink(snapshot, point));
            const link = svgElement("a", {
                href: href ?? snapshot.links.commits,
                target: "_blank",
                rel: "noopener noreferrer",
                tabindex: "0",
                class: "chart-bar-link",
            });
            const title = `${formatDate(point.week)}: ${point.count} ${point.count === 1 ? "commit" : "commits"}`;
            link.append(svgElement("title", {}, title));
            const bar = svgElement("rect", {
                x: String(x),
                y: String(y),
                width: String(barWidth),
                height: String(height),
                class: "chart-bar",
                rx: "0",
            });
            link.addEventListener("pointerenter", (event) => showTooltip(event, title));
            link.addEventListener("pointermove", (event) => showTooltip(event, title));
            link.addEventListener("pointerleave", hideTooltip);
            link.addEventListener("focus", (event) => showTooltip(event, title));
            link.addEventListener("blur", hideTooltip);
            link.append(bar);
            svg.append(link);
            if (table) {
                const row = element("tr");
                const week = element("td");
                const link = element("a", "", formatDate(point.week));
                const commitsHref = safeGithubUrl(href) ?? safeGithubUrl(snapshot.links.commits);
                if (commitsHref) link.href = commitsHref;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                week.append(link);
                row.append(week, element("td", "", String(point.count)));
                table.append(row);
            }
        });
        svg.append(
            svgElement(
                "text",
                { x: "32", y: "224", class: "chart-label" },
                formatDate(points[0].week)
            )
        );
        svg.append(
            svgElement(
                "text",
                { x: "688", y: "224", class: "chart-label", "text-anchor": "end" },
                formatDate(points[points.length - 1].week)
            )
        );
        svg.append(
            svgElement("text", { x: "32", y: "18", class: "chart-label" }, `Max ${maximum} / week`)
        );
        container.append(svg);
    };

    const renderDistribution = (
        selector: string,
        items: Array<PullRequestItem | IssueItem>,
        type: "pulls" | "issues"
    ) => {
        const container = root.querySelector<HTMLElement>(selector);
        if (!container) return;
        container.replaceChildren();
        const groups =
            type === "pulls"
                ? [
                      {
                          label: "Open",
                          count: items.filter((item) => item.state === "open").length,
                          query: "is:open",
                      },
                      {
                          label: "Closed",
                          count: items.filter((item) => item.state === "closed").length,
                          query: "is:closed",
                      },
                      {
                          label: "Merged",
                          count: items.filter((item) => item.state === "merged").length,
                          query: "is:merged",
                      },
                  ]
                : [
                      {
                          label: "Open",
                          count: items.filter((item) => item.state === "open").length,
                          query: "is:open",
                      },
                      {
                          label: "Closed",
                          count: items.filter((item) => item.state === "closed").length,
                          query: "is:closed",
                      },
                  ];
        const total = groups.reduce((sum, group) => sum + group.count, 0);
        if (!total) {
            container.append(element("p", "chart-empty", `No ${type} data in this snapshot.`));
            return;
        }
        groups.forEach((group) => {
            const row = element("div", "distribution-row");
            const url = new URL(`${snapshot.repository.url}/${type}`);
            url.searchParams.set("q", group.query);
            const link = element("a", "distribution-label", group.label);
            link.href = url.href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            const track = element("span", "distribution-track");
            const bar = element("span", "distribution-bar");
            bar.style.width = `${(group.count / total) * 100}%`;
            track.append(bar);
            row.append(
                link,
                track,
                element("strong", "distribution-value", formatNumber(group.count))
            );
            container.append(row);
        });
        container.append(
            element(
                "p",
                "chart-note",
                `Derived from ${total} retrieved ${type}; GitHub remains authoritative.`
            )
        );
    };

    const renderReleases = () => {
        const container = root.querySelector<HTMLElement>("[data-release-list]");
        if (!container) return;
        container.replaceChildren();
        if (!snapshot.releases.length) {
            container.append(
                element(
                    "p",
                    "chart-empty",
                    "No releases were retrieved. Draft releases are excluded."
                )
            );
            return;
        }
        snapshot.releases.slice(0, 8).forEach((release) => {
            const item = element("article", "release-item");
            const link = element("a", "release-title", `${release.tag} · ${release.name}`);
            const href = safeGithubUrl(release.url);
            if (href) link.href = href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            const meta = element(
                "p",
                "release-meta",
                `${formatDate(release.publishedAt)} · ${release.assets.length} assets${release.prerelease ? " · prerelease" : ""}`
            );
            item.append(link, meta);
            if (release.assets.length) {
                const assets = element("ul", "release-assets");
                release.assets.slice(0, 4).forEach((asset) => {
                    const li = element("li");
                    const assetLink = element("a", "", asset.name);
                    const href = safeGithubUrl(asset.url);
                    if (href) assetLink.href = href;
                    assetLink.target = "_blank";
                    assetLink.rel = "noopener noreferrer";
                    li.append(
                        assetLink,
                        element("span", "", ` · ${formatNumber(asset.downloads)} downloads`)
                    );
                    assets.append(li);
                });
                item.append(assets);
            }
            container.append(item);
        });
    };

    const renderFeed = () => {
        const container = root.querySelector<HTMLElement>("[data-activity-feed]");
        if (!container) return;
        const entries = [
            ...snapshot.commits.map((item) => ({
                type: "commits",
                label: "Commit",
                title: item.message.split("\n")[0],
                meta: `${item.shortSha}${item.authorName ? ` · ${item.authorName}` : ""}`,
                url: item.url,
                date: item.date,
            })),
            ...snapshot.pullRequests.map((item) => ({
                type: "pulls",
                label: item.state === "merged" ? "Merged PR" : "Pull request",
                title: `#${item.number} ${item.title}`,
                meta: item.userName ?? "Author unavailable",
                url: item.url,
                date: item.updatedAt ?? item.createdAt,
            })),
            ...snapshot.releases.map((item) => ({
                type: "releases",
                label: "Release",
                title: `${item.tag} · ${item.name}`,
                meta: `${item.assets.length} assets`,
                url: item.url,
                date: item.publishedAt,
            })),
            ...snapshot.issues.map((item) => ({
                type: "issues",
                label: "Issue",
                title: `#${item.number} ${item.title}`,
                meta: item.state,
                url: item.url,
                date: item.updatedAt ?? item.createdAt,
            })),
            ...snapshot.workflowRuns.map((item) => ({
                type: "workflows",
                label: "Workflow",
                title: item.name,
                meta: `${item.status ?? "status unknown"}${item.conclusion ? ` · ${item.conclusion}` : ""}`,
                url: item.url,
                date: item.updatedAt ?? item.createdAt,
            })),
        ]
            .filter((item) => feedFilter === "all" || item.type === feedFilter)
            .sort((a, b) => timestamp(b.date) - timestamp(a.date))
            .slice(0, 30);
        container.replaceChildren();
        root.querySelectorAll<HTMLButtonElement>("[data-feed-filter]").forEach((button) =>
            button.setAttribute("aria-pressed", String(button.dataset.feedFilter === feedFilter))
        );
        if (!entries.length) {
            container.append(
                element(
                    "p",
                    "chart-empty",
                    "No activity matches this filter in the retrieved snapshot."
                )
            );
            return;
        }
        const list = element("ol", "activity-feed-list");
        entries.forEach((entry) => {
            const item = element("li", "activity-feed-item");
            const marker = element("span", "feed-marker", entry.label);
            const link = element("a", "feed-title", entry.title);
            const href = safeGithubUrl(entry.url);
            if (href) link.href = href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            const meta = element(
                "span",
                "feed-meta",
                `${entry.meta} · ${formatDate(entry.date, true)} UTC`
            );
            item.append(marker, link, meta);
            list.append(item);
        });
        container.append(list);
    };

    const renderContributors = () => {
        const container = root.querySelector<HTMLElement>("[data-contributor-list]");
        if (!container) return;
        container.replaceChildren();
        if (!snapshot.contributors.length) {
            container.append(
                element("li", "chart-empty", "Contributor data is unavailable in this snapshot.")
            );
            return;
        }
        snapshot.contributors.slice(0, 12).forEach((contributor) => {
            const item = element("li", "contributor-item");
            const link = element("a", "contributor-link");
            const href = safeGithubUrl(contributor.url);
            if (href) link.href = href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            const initials = element(
                "span",
                "contributor-avatar contributor-initials",
                formatInitials(contributor.name)
            );
            initials.setAttribute("aria-hidden", "true");
            link.append(initials, element("span", "", contributor.name));
            item.append(
                link,
                element(
                    "span",
                    "contributor-count",
                    `${formatNumber(contributor.contributions)} commits`
                )
            );
            container.append(item);
        });
    };

    const renderWorkflows = () => {
        const container = root.querySelector<HTMLElement>("[data-workflow-list]");
        if (!container) return;
        container.replaceChildren();
        if (!snapshot.workflowRuns.length) {
            container.append(
                element("li", "chart-empty", "Workflow runs are unavailable in this snapshot.")
            );
            return;
        }
        snapshot.workflowRuns.slice(0, 8).forEach((run: WorkflowRunItem) => {
            const item = element("li", "metadata-row");
            const link = element("a", "", run.name);
            const href = safeGithubUrl(run.url);
            if (href) link.href = href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            item.append(
                link,
                element(
                    "span",
                    "",
                    `${run.status ?? "Unknown"}${run.conclusion ? ` · ${run.conclusion}` : ""} · ${formatDate(run.updatedAt ?? run.createdAt)}`
                )
            );
            container.append(item);
        });
    };

    const renderBranchesAndTags = () => {
        const branches = root.querySelector<HTMLElement>("[data-branch-list]");
        if (branches) {
            branches.replaceChildren();
            snapshot.branches.slice(0, 8).forEach((branch) => {
                const item = element("li", "metadata-row");
                const link = element("a", "", branch.name);
                const href = safeGithubUrl(branch.url);
                if (href) link.href = href;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                item.append(
                    link,
                    element("span", "", branch.protected ? "Protected" : "Unprotected")
                );
                branches.append(item);
            });
            if (!snapshot.branches.length)
                branches.append(element("li", "chart-empty", "Branch data unavailable."));
        }
        const tags = root.querySelector<HTMLElement>("[data-tag-list]");
        if (tags) {
            tags.replaceChildren();
            snapshot.tags.slice(0, 8).forEach((tag) => {
                const item = element("li", "metadata-row");
                const link = element("a", "", tag.name);
                const href = safeGithubUrl(tag.url);
                if (href) link.href = href;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                item.append(
                    link,
                    element("span", "", tag.commitSha?.slice(0, 7) ?? "Commit unavailable")
                );
                tags.append(item);
            });
            if (!snapshot.tags.length)
                tags.append(element("li", "chart-empty", "Tag data unavailable."));
        }
    };

    const renderTraffic = () => {
        const container = root.querySelector<HTMLElement>("[data-traffic-panel]");
        if (!container) return;
        container.hidden = !snapshot.traffic;
        if (!snapshot.traffic) return;
        setText("[data-traffic-views]", formatNumber(snapshot.traffic.views));
        setText("[data-traffic-visitors]", formatNumber(snapshot.traffic.uniqueVisitors));
        setText("[data-traffic-clones]", formatNumber(snapshot.traffic.clones));
        setText("[data-traffic-unique-clones]", formatNumber(snapshot.traffic.uniqueClones));
    };

    const renderApi = () => {
        const output = root.querySelector<HTMLElement>("[data-api-response]");
        if (output)
            output.textContent = JSON.stringify(
                {
                    generatedAt: snapshot.generatedAt,
                    synchronizedAt: snapshot.synchronizedAt,
                    source: snapshot.source,
                    syncMode: snapshot.syncMode,
                    stale: snapshot.stale,
                    freshness: snapshot.freshness,
                    rateLimit: snapshot.rateLimit,
                    errors: snapshot.errors,
                },
                null,
                2
            );
    };

    const render = () => {
        renderStatus();
        renderOverview();
        renderCommitChart();
        renderDistribution("[data-pr-chart]", snapshot.pullRequests, "pulls");
        renderDistribution("[data-issue-chart]", snapshot.issues, "issues");
        renderReleases();
        renderFeed();
        renderContributors();
        renderWorkflows();
        renderBranchesAndTags();
        renderTraffic();
        renderApi();
    };

    const schedule = () => {
        window.clearTimeout(refreshTimer);
        if (destroyed || !inView || document.hidden) return;
        refreshTimer = window.setTimeout(() => refresh(false), refreshInterval);
    };

    const refresh = async (force: boolean) => {
        if (destroyed) return;
        controller?.abort();
        controller = new AbortController();
        const currentController = controller;
        lastAttempt = Date.now();
        root.dataset.loading = "true";
        root.dataset.error = "false";
        if (refreshButton) refreshButton.disabled = true;
        if (refreshStatus)
            refreshStatus.textContent = force
                ? "Requesting a fresh GitHub snapshot…"
                : "Checking for a newer snapshot…";
        let next: GithubSnapshot | null = null;
        try {
            const response = await fetch(`/api/github/activity.json${force ? "?refresh=1" : ""}`, {
                headers: { Accept: "application/json" },
                cache: "no-store",
                signal: currentController.signal,
            });
            if (!response.ok) throw new Error(`Activity endpoint returned ${response.status}`);
            const value: unknown = await response.json();
            if (!isGithubSnapshot(value)) throw new Error("Invalid activity snapshot");
            next = value;
        } catch {
            if (currentController.signal.aborted) return;
            try {
                const response = await fetch("/data/github-activity.json", {
                    headers: { Accept: "application/json" },
                    cache: "no-store",
                    signal: currentController.signal,
                });
                if (!response.ok) throw new Error("Static snapshot unavailable");
                const value: unknown = await response.json();
                if (!isGithubSnapshot(value)) throw new Error("Invalid static snapshot");
                next = value;
            } catch {
                if (currentController.signal.aborted) return;
                root.dataset.error = "true";
                if (refreshStatus)
                    refreshStatus.textContent =
                        "Refresh failed. Previous data remains visible; try again later.";
            }
        }
        if (destroyed || currentController.signal.aborted) return;
        if (next) {
            snapshot = next;
            render();
            root.dataset.error = "false";
            if (refreshStatus)
                refreshStatus.textContent = `Updated from ${sourceLabel().toLowerCase()}.`;
            root.dispatchEvent(
                new CustomEvent("liora:github-updated", {
                    bubbles: true,
                    detail: {
                        source: snapshot.source,
                        stale: snapshot.stale,
                        synchronizedAt: snapshot.synchronizedAt,
                    },
                })
            );
        }
        controller = null;
        resetRefreshControls();
        schedule();
    };

    const onClick = (event: MouseEvent) => {
        if (!(event.target instanceof Element)) return;
        const button = event.target.closest<HTMLButtonElement>("button");
        if (!button || !root.contains(button)) return;
        if (button.hasAttribute("data-github-refresh")) refresh(true);
        if (button.dataset.activityRange) {
            range =
                button.dataset.activityRange === "all" ? 0 : Number(button.dataset.activityRange);
            renderCommitChart();
        }
        if (button.dataset.feedFilter) {
            feedFilter = button.dataset.feedFilter;
            renderFeed();
        }
    };

    const onVisibility = () => {
        if (document.hidden) window.clearTimeout(refreshTimer);
        else if (Date.now() - lastAttempt > refreshInterval) refresh(false);
        else schedule();
    };

    const resetRefreshControls = () => {
        root.dataset.loading = "false";
        if (refreshButton) refreshButton.disabled = false;
    };

    const onPageHide = () => {
        window.clearTimeout(refreshTimer);
        window.clearTimeout(initialTimer);
        if (controller) {
            controller.abort();
            controller = null;
            resetRefreshControls();
            if (refreshStatus) refreshStatus.textContent = "Refresh interrupted. Try again.";
        }
    };

    const onPageShow = () => {
        renderStatus();
        schedule();
    };

    const observer = new IntersectionObserver(
        (entries) => {
            inView = entries.some((entry) => entry.isIntersecting);
            if (inView) schedule();
            else window.clearTimeout(refreshTimer);
        },
        { threshold: 0.05 }
    );
    observer.observe(root);
    root.addEventListener("click", onClick);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    render();
    initialTimer = window.setTimeout(() => refresh(false), 350);

    return () => {
        destroyed = true;
        window.clearTimeout(refreshTimer);
        window.clearTimeout(initialTimer);
        controller?.abort();
        observer.disconnect();
        root.removeEventListener("click", onClick);
        document.removeEventListener("visibilitychange", onVisibility);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
        hideTooltip();
    };
}
