import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { providers, uploader } from "#lib/uploader.js";

const dir = mkdtempSync(join(tmpdir(), "liora-upload-"));
const file = join(dir, "a.jpg");
const data = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(4096, 7)]);
const bodies = [];
let server;

beforeAll(async () => {
    writeFileSync(file, data);
    server = createServer(async (req, res) => {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        bodies.push(Buffer.concat(chunks));
        res.end("https://example.test/ok");
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    providers[0].url = `http://127.0.0.1:${server.address().port}/`;
});

afterAll(() => {
    server.close();
    rmSync(dir, { recursive: true, force: true });
});

describe("upload accepts a file path", () => {
    it.each([
        ["path", file],
        ["buffer", data],
    ])("uploads the bytes from a %s", async (_, input) => {
        const result = await uploader(input, 1);
        expect(result.success).toBe(true);
        expect(bodies.at(-1).includes(data)).toBe(true);
    });
});
