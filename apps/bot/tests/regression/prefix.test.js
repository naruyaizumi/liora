import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createBot, dm } from "../helpers/bot.js";

let bot;
let runs = 0;
beforeAll(async () => (bot = await createBot()));
afterAll(() => bot.close());

describe("command matching", () => {
    it("accepts every entry of an array prefix", async () => {
        global.plugins["p.js"] = Object.assign(async () => runs++, {
            command: "arr",
            customPrefix: ["#", "$$"],
        });
        await bot.say("#arr", dm("62888"));
        await bot.say("$$arr", dm("62888"));
        expect(runs).toBe(2);
    });

    it("matches a global regex every time", async () => {
        runs = 0;
        global.plugins["p.js"] = Object.assign(async () => runs++, { command: /^flag$/g });
        for (let i = 0; i < 3; i++) await bot.say(".flag", dm("62888"));
        expect(runs).toBe(3);
    });
});
