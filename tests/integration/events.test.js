import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EVENTS } from "#core/socket/events.js";
import { createBot } from "../helpers/bot.js";

const require = createRequire(import.meta.url);

const declaredEvents = () => {
    const types = join(dirname(require.resolve("baileys")), "Types/Events.d.ts");
    const source = readFileSync(types, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    const names = [];
    for (const match of source.matchAll(
        /(?:type|interface) (?:Baileys|Business)EventMap\b[^{]*\{/g
    )) {
        let depth = 1;
        let level = "";
        for (let i = match.index + match[0].length; depth && i < source.length; i++) {
            if (source[i] === "{") depth++;
            else if (source[i] === "}") depth--;
            else if (depth === 1) level += source[i];
        }
        names.push(
            ...[...level.matchAll(/'([a-z][a-z.-]+)'\s*:|\b(call)\s*:/g)].map((m) => m[1] || m[2])
        );
    }
    return names;
};

let bot;
beforeAll(async () => (bot = await createBot()));
afterAll(() => bot.close());

describe("event engine", () => {
    it("covers every event declared by the installed Baileys", () => {
        expect(declaredEvents().filter((name) => !EVENTS.includes(name))).toEqual([]);
    });

    it("forwards an event to plugin hooks exactly once", async () => {
        const seen = [];
        global.plugins["hook.js"] = { events: { "message-capping.update": () => seen.push(1) } };
        bot.sock.ev.emit("message-capping.update", { capping_status: "NONE" });
        await expect.poll(() => seen.length).toBe(1);
    });
});
