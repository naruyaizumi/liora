export const searchCategories = [
    "Documentation",
    "Product",
    "Activity",
    "Playground",
    "Ecosystem",
    "Engineering",
    "Project",
] as const;

export type SearchCategory = (typeof searchCategories)[number];

export function getSearchCategory(pathname: string): SearchCategory {
    const path = pathname.replace(/\/+$/, "") || "/";
    if (path.startsWith("/docs")) return "Documentation";
    if (path.startsWith("/product")) return "Product";
    if (path.startsWith("/activity")) return "Activity";
    if (path.startsWith("/playground")) return "Playground";
    if (path.startsWith("/ecosystem")) return "Ecosystem";
    if (
        path.startsWith("/engineering") ||
        path.startsWith("/development") ||
        path.startsWith("/operations")
    )
        return "Engineering";
    return "Project";
}
