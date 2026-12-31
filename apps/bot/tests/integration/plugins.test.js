import { readdirSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createBot, PLUGINS } from "../helpers/bot.js";

let bot;
beforeAll(async () => (bot = await createBot({ plugins: true })));
afterAll(() => bot.close());

describe("plugins", () => {
    it("loads every plugin file", () => {
        const files = readdirSync(PLUGINS, { recursive: true }).filter((f) => f.endsWith(".ts"));
        expect(Object.keys(global.plugins).sort()).toEqual(files.sort());
    });
});
