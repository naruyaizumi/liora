import { describe, expect, it } from "vitest";
import { isOwner, ownerEntries } from "#lib/owner.js";

const sock = (pn) => ({
    decodeJid: (jid) => jid.replace(/:\d+@/, "@"),
    signalRepository: { lidMapping: { getPNForLID: async () => pn } },
});

describe("owner matching", () => {
    it("normalizes phone numbers", () => {
        expect(ownerEntries(["+62 812-3456", " ", "55@lid"])).toEqual(["628123456", "55@lid"]);
    });

    it("matches by phone number JID", async () => {
        await expect(isOwner(sock(), ["628123@s.whatsapp.net"], ["628123"])).resolves.toBe(true);
    });

    it("maps a LID sender back to its phone number", async () => {
        const mapped = sock("628123:0@s.whatsapp.net");
        await expect(isOwner(mapped, ["700@lid"], ["628123"])).resolves.toBe(true);
    });

    it("rejects strangers, groups and an empty owner list", async () => {
        await expect(isOwner(sock(), ["628999@s.whatsapp.net"], ["628123"])).resolves.toBe(false);
        await expect(isOwner(sock(), ["628123@g.us"], ["628123"])).resolves.toBe(false);
        await expect(isOwner(sock(), ["628123@s.whatsapp.net"], [])).resolves.toBe(false);
    });
});
