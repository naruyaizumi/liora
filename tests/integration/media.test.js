import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runJob, toOpus, toWebp } from "#lib/converter.js";

const ffmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const dir = mkdtempSync(join(tmpdir(), "liora-media-"));
const video = join(dir, "v.mp4");

describe.skipIf(!ffmpeg)("media conversion", () => {
    beforeAll(() => {
        execFileSync("ffmpeg", [
            ...["-y", "-loglevel", "error"],
            ...["-f", "lavfi", "-i", "testsrc=d=1:s=320x240"],
            ...["-f", "lavfi", "-i", "sine=d=1", "-shortest", video],
        ]);
    });
    afterAll(() => rmSync(dir, { recursive: true, force: true }));

    it.each([
        ["opus", toOpus],
        ["webp", toWebp],
    ])("converts video to %s", async (_, convert) => {
        const output = await runJob(() => convert(video));
        expect(output.length).toBeGreaterThan(100);
    });
});
