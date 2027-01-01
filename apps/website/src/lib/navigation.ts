export interface NavigationLink {
    label: string;
    href: string;
    description?: string;
}

export interface NavigationSection {
    id: string;
    title: string;
    href: string;
    description: string;
    links: NavigationLink[];
}

export const documentationSections: NavigationSection[] = [
    {
        id: "start",
        title: "Start here",
        href: "/docs",
        description: "Install, configure, and extend the WhatsApp bot component.",
        links: [
            { label: "Documentation overview", href: "/docs" },
            { label: "Bot installation & configuration", href: "/docs/installation" },
            { label: "Bot plugin development", href: "/docs/plugins" },
            { label: "Bot internal API reference", href: "/docs/api" },
            { label: "Bot troubleshooting", href: "/docs/troubleshooting" },
        ],
    },
    {
        id: "engineering",
        title: "Engineering",
        href: "/engineering",
        description: "Architecture, security, and engineering practices.",
        links: [
            { label: "Architecture", href: "/engineering#architecture" },
            { label: "Technology stack", href: "/engineering#stack" },
            { label: "Engineering standards", href: "/engineering#standards" },
            { label: "Security", href: "/engineering#security" },
            { label: "Testing", href: "/engineering#testing" },
            { label: "Performance & errors", href: "/engineering#performance" },
        ],
    },
    {
        id: "development",
        title: "Contribute",
        href: "/development",
        description: "Set up a workspace and contribute through review.",
        links: [
            { label: "Development setup", href: "/development#setup" },
            { label: "Coding conventions", href: "/development#conventions" },
            { label: "Testing procedures", href: "/development#testing" },
            { label: "Pull requests", href: "/development#pull-requests" },
        ],
    },
    {
        id: "operations",
        title: "Operate",
        href: "/operations",
        description: "Releases, dependencies, and automation.",
        links: [
            { label: "Releases", href: "/operations#releases" },
            { label: "Dependencies", href: "/operations#dependencies" },
            { label: "CI/CD", href: "/operations#ci-cd" },
            { label: "Versioning", href: "/operations#versioning" },
        ],
    },
    {
        id: "governance",
        title: "Project",
        href: "/governance",
        description: "Ownership, permissions, and decision boundaries.",
        links: [
            { label: "Ownership", href: "/governance#ownership" },
            { label: "AI autonomy boundaries", href: "/governance#ai-boundaries" },
            { label: "Permissions", href: "/governance#permissions" },
            { label: "Decision-making", href: "/governance#decisions" },
        ],
    },
];

export const primaryNavigation = [
    { label: "Docs", href: "/docs" },
    { label: "Engineering", href: "/engineering" },
    { label: "Operations", href: "/operations" },
    { label: "Governance", href: "/governance" },
];

export const documentationPages = documentationSections.flatMap((section) => [
    {
        title: section.title === "Start here" ? "Documentation overview" : section.title,
        href: section.href,
    },
    ...section.links
        .filter((link) => !link.href.includes("#") && link.href !== section.href)
        .map((link) => ({ title: link.label, href: link.href })),
]);

export function normalizePath(pathname: string): string {
    if (pathname === "/") return pathname;
    return pathname.replace(/\/+$/, "") || "/";
}

export function getCurrentSection(pathname: string): NavigationSection | undefined {
    const path = normalizePath(pathname);
    return [...documentationSections]
        .sort((a, b) => b.href.length - a.href.length)
        .find((section) => path === section.href || path.startsWith(`${section.href}/`));
}

export function getAdjacentDocumentation(pathname: string): {
    prevPage: { title: string; href: string } | null;
    nextPage: { title: string; href: string } | null;
} {
    const path = normalizePath(pathname);
    const pages = documentationPages.filter(
        (page, index, all) => all.findIndex((candidate) => candidate.href === page.href) === index
    );
    const index = pages.findIndex((page) => normalizePath(page.href) === path);
    return {
        prevPage: index > 0 ? pages[index - 1] : null,
        nextPage: index >= 0 && index < pages.length - 1 ? pages[index + 1] : null,
    };
}
