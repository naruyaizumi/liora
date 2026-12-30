import { EventEmitter } from "node:events";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { destroyCalls, getCalls } from "#lib/calls.js";
import { createBot, inGroup, member } from "../helpers/bot.js";

const OWNER = inGroup("888@lid", "628999000");
const placed = [];
let bot;

beforeAll(async () => {
    bot = await createBot({ plugins: true });
    bot.sock.participants = [
        member("888@lid", "628999000@s.whatsapp.net", "admin"),
        ...Array.from({ length: 40 }, (_, i) =>
            member(`${5000 + i}@lid`, `62700${i}@s.whatsapp.net`)
        ),
    ];
    const call = () =>
        Object.assign(new EventEmitter(), { id: `c${placed.length}`, status: "active" });
    await getCalls(bot.sock, async () => ({
        createCallManager: () =>
            Object.assign(new EventEmitter(), {
                placeGroupCall: async (targets, options) => {
                    placed.push({ targets, options });
                    return call();
                },
                destroy: async () => {},
            }),
    }));
});

afterAll(async () => {
    await destroyCalls();
    bot.close();
});

describe("group calls in large groups", () => {
    it("refuses to ring more than 31 people", async () => {
        await bot.say(".call group confirm", OWNER);
        expect(placed).toHaveLength(0);
        expect(bot.texts().join()).toContain("at most 31");
    });

    it("rings picked members in a call that is not tied to the group", async () => {
        await bot.deliver(
            {
                extendedTextMessage: {
                    text: ".call group confirm @a",
                    contextInfo: { mentionedJid: ["5001@lid", "5002@lid"] },
                },
            },
            OWNER
        );
        expect(placed.at(-1)).toMatchObject({ targets: ["5001@lid", "5002@lid"] });
        expect(placed.at(-1).options.group).toBeUndefined();
    });
});
