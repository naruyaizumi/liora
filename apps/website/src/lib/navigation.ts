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
        id: "product",
        title: "Product",
        href: "/product",
        description: "Current automation capabilities and integration boundaries.",
        links: [
            { label: "Product overview", href: "/product" },
            { label: "Messaging & groups", href: "/product#messaging" },
            { label: "Media & tools", href: "/product#media" },
            { label: "Extensibility", href: "/product#extensibility" },
            { label: "Maturity & limits", href: "/product#maturity" },
        ],
    },
    {
        id: "ecosystem",
        title: "Ecosystem",
        href: "/ecosystem",
        description: "Independent components, technologies, and contribution paths.",
        links: [
            { label: "Ecosystem overview", href: "/ecosystem" },
            { label: "Current components", href: "/ecosystem#components" },
            { label: "Integration boundaries", href: "/ecosystem#integrations" },
            { label: "Contribution paths", href: "/ecosystem#contribute" },
            { label: "Future directions", href: "/ecosystem#directions" },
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
        id: "project",
        title: "Project",
        href: "/project",
        description: "Identity, direction, releases, and contribution.",
        links: [
            { label: "Project overview", href: "/project" },
            { label: "Philosophy", href: "/project#philosophy" },
            { label: "Direction", href: "/project#direction" },
            { label: "Releases", href: "/project#releases" },
            { label: "Contribute", href: "/project#contribute" },
            { label: "License", href: "/project#license" },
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
        title: "Governance",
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
    { label: "Product", href: "/product" },
    { label: "Activity", href: "/activity" },
    { label: "Playground", href: "/playground" },
    { label: "Docs", href: "/docs" },
    { label: "Ecosystem", href: "/ecosystem" },
    { label: "Project", href: "/project" },
];

export const secondaryNavigation = [
    { label: "Engineering", href: "/engineering" },
    { label: "Development", href: "/development" },
    { label: "Operations", href: "/operations" },
    { label: "Governance", href: "/governance" },
    { label: "Search", href: "/search" },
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
