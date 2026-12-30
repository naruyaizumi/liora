import { describe, expect, it } from "vitest";
import { inviteCodeOf, jidOf, pick, restOf } from "#lib/subcommand.js";

describe("subcommand helpers", () => {
    it("reads a JID or phone number", () => {
        expect(jidOf("to 1234-55@g.us", "x")).toBe("1234-55@g.us");
        expect(jidOf("+62 812 345 678", "x")).toBe("62812345678@s.whatsapp.net");
        expect(jidOf("", "fallback")).toBe("fallback");
    });

    it("extracts invite codes", () => {
        expect(inviteCodeOf("join https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrSt")).toBe(
            "AbCdEfGhIjKlMnOpQrSt"
        );
        expect(inviteCodeOf("nothing here")).toBeUndefined();
    });

    it("keeps line breaks after the subcommand", () => {
        expect(restOf(".g desc line one\nline two")).toBe("line one\nline two");
    });

    it("rejects unknown choices", () => {
        expect(() => pick({ on: 1 }, "maybe")).toThrow("Use on");
    });
});
