import { setTimeout as sleep } from "node:timers/promises";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createBot, now } from "../helpers/bot.js";

const jid = "62888@s.whatsapp.net";
let bot;
const lookups = [];

beforeAll(async () => {
    bot = await createBot();
    const manager = bot.sock.messageRetryManager;
    const original = manager.getRecentMessage.bind(manager);
    manager.getRecentMessage = (to, id) => {
        const found = original(to, id);
        lookups.push({ id, found: !!found });
        return found;
    };
});
afterAll(() => bot.close());

const retry = async (id) => {
    const t = String(now());
    bot.sock.ws.emit("CB:receipt", {
        tag: "receipt",
        attrs: { id, from: jid, type: "retry", t },
        content: [
            { tag: "retry", attrs: { v: "1", count: "1", id, t } },
            { tag: "registration", attrs: {}, content: Buffer.from([0, 0, 0, 1]) },
        ],
    });
    await sleep(300);
};

describe("a deleted message is never resent", () => {
    it("is gone from the retry cache and the store after a phone delete", async () => {
        const { key } = await bot.sock.sendMessage(jid, { text: "delete me" });
        await retry(key.id);
        expect(lookups).toContainEqual({ id: key.id, found: true });

        bot.sock.ev.emit("messages.update", [{ key, update: { message: null } }]);
        await sleep(100);
        lookups.length = 0;
        await retry(key.id);

        expect(lookups.filter((l) => l.id === key.id && l.found)).toEqual([]);
        await expect(bot.store.getMessage(key)).resolves.toBeUndefined();
    });
});
