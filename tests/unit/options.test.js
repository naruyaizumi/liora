import { describe, expect, it } from "vitest";
import { socketConfig } from "#core/socket/options.js";

const build = (env) =>
    socketConfig({
        state: { creds: {}, keys: { get() {}, set() {} } },
        version: [2, 3000, 1],
        logger: { child: () => ({}) },
        store: { state: { cache: () => ({}) } },
        env,
    });

describe("socket options", () => {
    it("uses a web browser identity by default, also with full history", () => {
        expect(build({}).browser[1]).toBe("Safari");
        expect(build({ SYNC_FULL_HISTORY: "true" }).browser[1]).toBe("Safari");
    });

    it("selects desktop only when asked", () => {
        expect(build({ BROWSER: "windows" }).browser.slice(0, 2)).toEqual(["Windows", "Desktop"]);
    });
});
