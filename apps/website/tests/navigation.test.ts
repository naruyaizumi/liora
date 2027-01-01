import { describe, expect, it } from "bun:test";
import {
    getAdjacentDocumentation,
    getCurrentSection,
    normalizePath,
} from "../src/lib/navigation.js";

describe("documentation navigation", () => {
    it("normalizes trailing slashes", () => {
        expect(normalizePath("/docs/installation/")).toBe("/docs/installation");
        expect(normalizePath("/")).toBe("/");
    });

    it("selects the nearest section for nested routes", () => {
        expect(getCurrentSection("/docs/installation")?.id).toBe("start");
        expect(getCurrentSection("/engineering")?.id).toBe("engineering");
    });

    it("provides previous and next documentation pages", () => {
        const adjacent = getAdjacentDocumentation("/docs/installation");
        expect(adjacent.prevPage?.href).toBe("/docs");
        expect(adjacent.nextPage?.href).toBe("/docs/plugins");
    });
});
