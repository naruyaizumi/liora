import { chatModificationToAppPatch } from "baileys";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createBot, dm } from "../helpers/bot.js";

let bot;
beforeAll(async () => (bot = await createBot()));
afterAll(() => bot.close());

describe("stored messages for chat actions", () => {
    it("carry the chat in their key", async () => {
        const { remoteJid } = dm("62888");
        await bot.say("hello", dm("62888"));
        const lastMessages = bot.store.lastMessages(remoteJid);
        expect(lastMessages[0].key.remoteJid).toBe(remoteJid);
        expect(() =>
            chatModificationToAppPatch({ archive: true, lastMessages }, remoteJid)
        ).not.toThrow();
    });
});
