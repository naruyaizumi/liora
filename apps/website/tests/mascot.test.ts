import { describe, expect, it } from "bun:test";
import atlasData from "../public/sprites/liora-mascot-atlas.json";
import { parseSpriteAtlas } from "../src/lib/mascot/atlas.js";
import {
    SequenceMatcher,
    konamiSequence,
    readDiscoveries,
    recordDiscovery,
} from "../src/lib/mascot/easter-eggs.js";
import { isMascotState, stateGroup, transitionMascot } from "../src/lib/mascot/state-machine.js";
import { mascotStates } from "../src/lib/mascot/types.js";

class MemoryStorage implements Storage {
    private values = new Map<string, string>();
    get length(): number {
        return this.values.size;
    }
    clear(): void {
        this.values.clear();
    }
    getItem(key: string): string | null {
        return this.values.get(key) ?? null;
    }
    key(index: number): string | null {
        return [...this.values.keys()][index] ?? null;
    }
    removeItem(key: string): void {
        this.values.delete(key);
    }
    setItem(key: string, value: string): void {
        this.values.set(key, value);
    }
}

describe("mascot sprite atlas", () => {
    it("validates the generated atlas and covers every animation state", () => {
        const atlas = parseSpriteAtlas(atlasData);
        expect(atlas).not.toBeNull();
        expect(atlas?.frames).toHaveLength(28);
        expect(new Set(atlas?.frames.map((frame) => frame.state))).toEqual(new Set(mascotStates));
        atlas?.frames.forEach((frame) => {
            expect(frame.x + frame.width).toBeLessThanOrEqual(atlas.atlasWidth);
            expect(frame.y + frame.height).toBeLessThanOrEqual(atlas.atlasHeight);
            expect(frame.duration).toBeGreaterThanOrEqual(40);
        });
    });

    it("rejects invalid paths, durations, and out-of-bounds frames", () => {
        const invalidPath = { ...atlasData, image: "https://example.com/atlas.png" };
        expect(parseSpriteAtlas(invalidPath)).toBeNull();
        const invalidDuration = JSON.parse(JSON.stringify(atlasData)) as typeof atlasData;
        invalidDuration.frames[0].duration = 1;
        expect(parseSpriteAtlas(invalidDuration)).toBeNull();
        const invalidBounds = JSON.parse(JSON.stringify(atlasData)) as typeof atlasData;
        invalidBounds.frames[0].x = invalidBounds.atlasWidth;
        expect(parseSpriteAtlas(invalidBounds)).toBeNull();
    });
});

describe("mascot state machine", () => {
    it("handles movement, interaction, boundaries, and reset transitions", () => {
        expect(transitionMascot("idle", { type: "run" })).toBe("run");
        expect(transitionMascot("run", { type: "pointer" })).toBe("react");
        expect(transitionMascot("idle", { type: "top" })).toBe("jump");
        expect(transitionMascot("idle", { type: "bottom" })).toBe("celebrate");
        expect(transitionMascot("rocket", { type: "fall" })).toBe("rocket");
        expect(transitionMascot("speak", { type: "reset" })).toBe("idle");
        expect(stateGroup("climb")).toBe("moving");
        expect(stateGroup("sleep")).toBe("resting");
        expect(stateGroup("celebrate")).toBe("reacting");
        expect(isMascotState("rocket")).toBe(true);
        expect(isMascotState("flying")).toBe(false);
    });
});

describe("mascot discoveries", () => {
    it("recognizes the complete Konami signal sequence", () => {
        const matcher = new SequenceMatcher(konamiSequence);
        const results = konamiSequence.map((key) => matcher.push(key));
        expect(results.slice(0, -1).every((result) => !result)).toBe(true);
        expect(results.at(-1)).toBe(true);
    });

    it("retains a valid suffix after a mismatch", () => {
        const matcher = new SequenceMatcher(["a", "a", "b"]);
        expect(matcher.push("a")).toBe(false);
        expect(matcher.push("a")).toBe(false);
        expect(matcher.push("a")).toBe(false);
        expect(matcher.push("b")).toBe(true);
    });

    it("filters persisted IDs and records discoveries defensively", () => {
        const storage = new MemoryStorage();
        storage.setItem("liora-discoveries", JSON.stringify(["origin-pixel", "invented", 4]));
        expect([...readDiscoveries(storage)]).toEqual(["origin-pixel"]);
        expect([...recordDiscovery(storage, "bottom-rocket")].sort()).toEqual([
            "bottom-rocket",
            "origin-pixel",
        ]);
        expect([...readDiscoveries(storage)].sort()).toEqual(["bottom-rocket", "origin-pixel"]);
        storage.setItem("liora-discoveries", "not-json");
        expect(readDiscoveries(storage).size).toBe(0);
        expect(recordDiscovery(undefined, "path-five").has("path-five")).toBe(true);
    });
});
