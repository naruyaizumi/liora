import { describe, expect, it } from "bun:test";
import {
    AUTO_THEME,
    getTheme,
    isThemeId,
    resolveTheme,
    themeForHour,
    themes,
} from "../src/lib/themes.js";

describe("living-world themes", () => {
    it("covers the full day cycle plus seasonal and medieval themes", () => {
        const ids = themes.map((theme) => theme.id);
        expect(ids).toContain(AUTO_THEME);
        ["dawn", "morning", "noon", "afternoon", "golden", "sunset", "evening", "night"].forEach(
            (id) => expect(ids).toContain(id)
        );
        expect(ids).toContain("autumn-day");
        expect(ids).toContain("autumn-night");
        expect(ids).toContain("medieval");
        expect(new Set(ids).size).toBe(ids.length);
        themes.forEach((theme) => {
            expect(theme.label.length).toBeGreaterThan(0);
            expect(theme.chrome).toMatch(/^#[0-9a-f]{6}$/i);
        });
    });

    it("maps local hours to the reference times of day", () => {
        expect(themeForHour(5.5)).toBe("dawn");
        expect(themeForHour(9)).toBe("morning");
        expect(themeForHour(12)).toBe("noon");
        expect(themeForHour(15)).toBe("afternoon");
        expect(themeForHour(18)).toBe("golden");
        expect(themeForHour(19.5)).toBe("sunset");
        expect(themeForHour(21)).toBe("evening");
        expect(themeForHour(23)).toBe("night");
        expect(themeForHour(2)).toBe("night");
    });

    it("resolves auto from the clock and honors explicit choices", () => {
        expect(resolveTheme("auto", new Date(2024, 0, 1, 12, 0))).toBe("noon");
        expect(resolveTheme(null, new Date(2024, 0, 1, 23, 30))).toBe("night");
        expect(resolveTheme("medieval", new Date(2024, 0, 1, 12, 0))).toBe("medieval");
        expect(resolveTheme("autumn-night", new Date(2024, 0, 1, 12, 0))).toBe("autumn-night");
        expect(resolveTheme("bogus", new Date(2024, 0, 1, 12, 0))).toBe("noon");
        expect(isThemeId("golden")).toBe(true);
        expect(isThemeId("nope")).toBe(false);
        expect(getTheme("medieval").kind).toBe("fantasy");
    });
});
