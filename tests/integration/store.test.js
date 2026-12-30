import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { proto } from "baileys";
import { afterAll, describe, expect, it } from "vitest";
import { openStore } from "#core/store/database.js";

const dir = mkdtempSync(join(tmpdir(), "liora-store-"));
const path = join(dir, "store.db");
const key = { remoteJid: "1@s.whatsapp.net", id: "OLD", fromMe: false };
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("message store", () => {
    it("upgrades an old database without losing data", async () => {
        const old = new DatabaseSync(path);
        old.exec(
            "CREATE TABLE messages (chat TEXT NOT NULL, id TEXT NOT NULL, from_me INTEGER NOT NULL, alt TEXT, ts INTEGER NOT NULL, starred INTEGER NOT NULL DEFAULT 0, data BLOB NOT NULL, PRIMARY KEY (chat, id, from_me))"
        );
        old.prepare("INSERT INTO messages (chat,id,from_me,ts,data) VALUES (?,?,?,?,?)").run(
            key.remoteJid,
            key.id,
            0,
            Math.floor(Date.now() / 1000),
            proto.Message.encode({ conversation: "kept" }).finish()
        );
        old.close();

        const store = openStore(path);
        await expect(store.getMessage(key)).resolves.toMatchObject({ conversation: "kept" });
        store.close();
    });

    it("is readable only by its owner", () => {
        expect(statSync(path).mode & 0o777).toBe(0o600);
    });

    it("claims a message once across restarts", () => {
        const first = openStore(path);
        expect(first.state.claim("c", "1")).toBe(true);
        first.close();
        const second = openStore(path);
        expect(second.state.claim("c", "1")).toBe(false);
        second.close();
    });
});
