import { nearestPaletteIndex } from "./palette.js";
import type { Rgb } from "./palette.js";

export type DitherMethod = "none" | "bayer4" | "floyd-steinberg";

export const bayer4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
] as const;

function clampChannel(value: number): number {
    return Math.max(0, Math.min(255, value));
}

export function ditherIndices(
    pixels: Rgb[],
    width: number,
    height: number,
    palette: Rgb[],
    method: DitherMethod
): Uint8Array {
    if (
        width <= 0 ||
        height <= 0 ||
        width * height !== pixels.length ||
        width * height > 1_000_000
    ) {
        throw new Error("Invalid dithering dimensions");
    }
    if (palette.length === 0 || palette.length > 256) throw new Error("Invalid palette size");
    const output = new Uint8Array(pixels.length);
    const working = pixels.map((color) => ({ ...color }));

    for (let y = 0; y < height; y += 1) {
        const reverse = method === "floyd-steinberg" && y % 2 === 1;
        for (let step = 0; step < width; step += 1) {
            const x = reverse ? width - 1 - step : step;
            const index = y * width + x;
            const original = working[index];
            let adjusted = original;
            if (method === "bayer4") {
                const threshold = (bayer4[y % 4][x % 4] + 0.5) / 16 - 0.5;
                adjusted = {
                    r: clampChannel(original.r + threshold * 32),
                    g: clampChannel(original.g + threshold * 32),
                    b: clampChannel(original.b + threshold * 32),
                };
            }
            const nearest = nearestPaletteIndex(adjusted, palette);
            output[index] = nearest;
            if (method !== "floyd-steinberg") continue;
            const selected = palette[nearest];
            const error = {
                r: original.r - selected.r,
                g: original.g - selected.g,
                b: original.b - selected.b,
            };
            const direction = reverse ? -1 : 1;
            const distribute = (xx: number, yy: number, weight: number) => {
                if (xx < 0 || xx >= width || yy >= height) return;
                const target = working[yy * width + xx];
                target.r = clampChannel(target.r + error.r * weight);
                target.g = clampChannel(target.g + error.g * weight);
                target.b = clampChannel(target.b + error.b * weight);
            };
            distribute(x + direction, y, 7 / 16);
            distribute(x - direction, y + 1, 3 / 16);
            distribute(x, y + 1, 5 / 16);
            distribute(x + direction, y + 1, 1 / 16);
        }
    }
    return output;
}

export function indicesToRgba(indices: Uint8Array, palette: Rgb[]): Uint8ClampedArray {
    const output = new Uint8ClampedArray(indices.length * 4);
    indices.forEach((paletteIndex, index) => {
        const color = palette[paletteIndex];
        const offset = index * 4;
        output[offset] = color.r;
        output[offset + 1] = color.g;
        output[offset + 2] = color.b;
        output[offset + 3] = 255;
    });
    return output;
}
