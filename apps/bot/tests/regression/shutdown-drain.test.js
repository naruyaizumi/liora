import { setTimeout as sleep } from "node:timers/promises";
import { describe, expect, it } from "bun:test";
import { EventManager } from "#core/socket/lifecycle";

describe("shutdown", () => {
    it("waits for running commands before closing", async () => {
        const manager = new EventManager();
        let done = false;
        const task = sleep(100).then(() => (done = true));
        manager.inflight.add(task);
        await manager.drain({ ev: { off() {} } });
        expect(done).toBe(true);
    });
});
