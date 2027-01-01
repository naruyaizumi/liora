import { isMascotState } from "./state-machine.js";
import type { SpriteAtlas } from "./types.js";

export function parseSpriteAtlas(value: unknown): SpriteAtlas | null {
    if (!value || typeof value !== "object") return null;
    const candidate = value as Partial<SpriteAtlas>;
    if (
        typeof candidate.name !== "string" ||
        typeof candidate.image !== "string" ||
        !candidate.image.startsWith("/sprites/") ||
        !Number.isInteger(candidate.frameWidth) ||
        !Number.isInteger(candidate.frameHeight) ||
        !Number.isInteger(candidate.atlasWidth) ||
        !Number.isInteger(candidate.atlasHeight) ||
        !Array.isArray(candidate.frames) ||
        candidate.frames.length === 0
    ) {
        return null;
    }
    const valid = candidate.frames.every(
        (frame) =>
            frame &&
            isMascotState(frame.state) &&
            Number.isInteger(frame.index) &&
            frame.index >= 0 &&
            Number.isFinite(frame.duration) &&
            frame.duration >= 40 &&
            frame.duration <= 5000 &&
            typeof frame.loop === "boolean" &&
            Number.isInteger(frame.x) &&
            Number.isInteger(frame.y) &&
            frame.x >= 0 &&
            frame.y >= 0 &&
            frame.x + frame.width <= (candidate.atlasWidth ?? 0) &&
            frame.y + frame.height <= (candidate.atlasHeight ?? 0) &&
            frame.width === candidate.frameWidth &&
            frame.height === candidate.frameHeight
    );
    return valid ? (candidate as SpriteAtlas) : null;
}
