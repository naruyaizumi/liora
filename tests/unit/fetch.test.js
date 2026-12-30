import { describe, expect, it } from "vitest";
import { isBlockedAddress, safeFetch } from "#lib/fetch.js";

describe("SSRF guard", () => {
    it.each(["127.0.0.1", "10.0.0.1", "169.254.169.254", "::1", "::ffff:127.0.0.1", "fd00::1"])(
        "blocks %s",
        (address) => expect(isBlockedAddress(address)).toBeTruthy()
    );

    it("allows a public address", () => {
        expect(isBlockedAddress("1.1.1.1")).toBeFalsy();
    });

    it("refuses to fetch a private URL", async () => {
        await expect(safeFetch("http://127.0.0.1:1/x")).rejects.toThrow(/private/);
    });
});
