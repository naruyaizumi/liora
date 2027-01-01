import { describe, expect, it } from "bun:test";
import {
    getAdjacentDocumentation,
    getCurrentSection,
    normalizePath,
    primaryNavigation,
    secondaryNavigation,
} from "../src/lib/navigation.js";

describe("documentation navigation", () => {
    it("normalizes trailing slashes", () => {
        expect(normalizePath("/docs/installation/")).toBe("/docs/installation");
        expect(normalizePath("/")).toBe("/");
    });

    it("selects the nearest section for nested routes", () => {
        expect(getCurrentSection("/docs/installation")?.id).toBe("start");
        expect(getCurrentSection("/product")?.id).toBe("product");
        expect(getCurrentSection("/ecosystem")?.id).toBe("ecosystem");
        expect(getCurrentSection("/engineering")?.id).toBe("engineering");
        expect(getCurrentSection("/project")?.id).toBe("project");
    });

    it("keeps primary and secondary destinations explicit", () => {
        expect(primaryNavigation.map((item) => item.href)).toEqual([
            "/product",
            "/activity",
            "/playground",
            "/docs",
            "/ecosystem",
            "/project",
        ]);
        expect(secondaryNavigation.map((item) => item.href)).toEqual([
            "/engineering",
            "/development",
            "/operations",
            "/governance",
            "/search",
        ]);
    });

    it("provides previous and next documentation pages", () => {
        const adjacent = getAdjacentDocumentation("/docs/installation");
        expect(adjacent.prevPage?.href).toBe("/docs");
        expect(adjacent.nextPage?.href).toBe("/docs/plugins");
    });
});
