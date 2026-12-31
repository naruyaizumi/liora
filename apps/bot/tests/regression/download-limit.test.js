import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createBot } from "../helpers/bot.js";

let bot;
beforeAll(async () => (bot = await createBot()));
afterAll(() => bot.close());

describe("buffered downloads", () => {
    it("refuses media over 100 MB without fetching it", async () => {
        const video = {
            url: "https://mmg.whatsapp.net/x",
            mediaKey: Buffer.alloc(32),
            fileLength: 200 * 1024 * 1024,
        };
        const output = await bot.sock.downloadMedia({
            key: { id: "B" },
            message: { videoMessage: video },
        });
        expect(output).toHaveLength(0);
    });
});
