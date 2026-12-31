import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createBot, dm, inGroup } from "../helpers/bot.js";

const ADMIN = inGroup("111@lid", "628111");
const USER = inGroup("222@lid", "628222");

let bot;
const calls = [];
beforeAll(async () => {
    bot = await createBot({ plugins: true });
    global.plugins["probe.js"] = Object.assign(async (m) => calls.push(m.id), {
        command: "probe",
    });
});
afterAll(() => bot.close());

describe("message pipeline", () => {
    it("runs a command once, even when redelivered", async () => {
        const key = await bot.say(".probe", dm("62888"));
        await bot.say(".probe", { ...dm("62888"), id: key.id });
        expect(calls).toEqual([key.id]);
        expect(bot.read).toContain(key.id);
    });

    it("ignores stale messages", async () => {
        await bot.say(".probe", dm("62888"), { age: 3600 });
        expect(calls).toHaveLength(1);
    });

    it("keeps owner commands for owners", async () => {
        await bot.say("> 1+1", dm("62888"));
        expect(bot.texts().join()).not.toContain("2");
    });

    it("auto deletes members but not admins with .g dl", async () => {
        await bot.say(".g dl on", ADMIN);
        await bot.say("spam", USER);
        expect(bot.sent.map((s) => s.content.delete?.participant)).toContain("222@lid");
        await bot.say("admin talk", ADMIN);
        expect(bot.sent.filter((s) => s.content.delete)).toHaveLength(0);
        await bot.say(".g dl off", ADMIN);
    });

    it("does not let members change group settings", async () => {
        await bot.say(".g dl on", USER);
        expect(bot.store.state.getSetting("123@g.us", "dl")).toBeUndefined();
    });
});
