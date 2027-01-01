import { describe, expect, it } from "bun:test";
import { normalizeActivity } from "../src/lib/github/activity.js";

describe("project activity", () => {
    it("normalizes verified repository and release fields", () => {
        const activity = normalizeActivity(
            { default_branch: "main", pushed_at: "2027-01-01T12:00:00Z" },
            {
                tag_name: "v0.0.1",
                name: "Release v0.0.1",
                html_url: "https://github.com/naruyaizumi/liora/releases/tag/v0.0.1",
                published_at: "2027-01-01T02:17:16Z",
            }
        );

        expect(activity.isLive).toBe(true);
        expect(activity.defaultBranch).toBe("main");
        expect(activity.pushedAt).toBe("2027-01-01T12:00:00Z");
        expect(activity.release?.tag).toBe("v0.0.1");
        expect(activity.release?.publishedAt).toBe("2027-01-01T02:17:16Z");
    });

    it("uses an offline-safe fallback for missing data", () => {
        const activity = normalizeActivity(null, null);

        expect(activity.isLive).toBe(false);
        expect(activity.defaultBranch).toBe("main");
        expect(activity.pushedAt).toBeNull();
        expect(activity.release).toBeNull();
    });

    it("rejects invalid dates and incomplete releases", () => {
        const activity = normalizeActivity(
            { default_branch: "main", pushed_at: "not-a-date" },
            { tag_name: "v1.0.0", html_url: "https://example.com/release" }
        );

        expect(activity.pushedAt).toBeNull();
        expect(activity.release).toBeNull();
    });

    it("does not mark malformed repository data as live", () => {
        const activity = normalizeActivity({ default_branch: 42 }, null);

        expect(activity.isLive).toBe(false);
        expect(activity.defaultBranch).toBe("main");
    });
});
