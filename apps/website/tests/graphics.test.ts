import { describe, expect, it } from "bun:test";
import { ditherIndices, indicesToRgba } from "../src/lib/graphics/dithering.js";
import {
    hexToRgb,
    nearestPaletteIndex,
    pixelPalettes,
    rgbToHex,
} from "../src/lib/graphics/palette.js";
import type { Rgb } from "../src/lib/graphics/palette.js";

const black: Rgb = { r: 0, g: 0, b: 0 };
const white: Rgb = { r: 255, g: 255, b: 255 };

describe("pixel color and palette utilities", () => {
    it("round-trips six-digit colors and rejects ambiguous formats", () => {
        expect(hexToRgb("#64d8ff")).toEqual({ r: 100, g: 216, b: 255 });
        expect(rgbToHex({ r: 100, g: 216, b: 255 })).toBe("#64d8ff");
        expect(() => hexToRgb("#fff")).toThrow("Invalid six-digit hex color");
        expect(() => hexToRgb("not-a-color")).toThrow("Invalid six-digit hex color");
    });

    it("uses deterministic nearest-color selection and unique palette IDs", () => {
        expect(nearestPaletteIndex({ r: 250, g: 250, b: 250 }, [black, white])).toBe(1);
        expect(nearestPaletteIndex({ r: 5, g: 5, b: 5 }, [black, white])).toBe(0);
        expect(new Set(pixelPalettes.map((palette) => palette.id)).size).toBe(pixelPalettes.length);
        pixelPalettes.forEach((palette) => {
            [
                ...palette.sky,
                ...palette.ground,
                ...palette.water,
                palette.outline,
                palette.signal,
                palette.amber,
                palette.mint,
                palette.paper,
            ].forEach((color) => {
                expect(() => hexToRgb(color)).not.toThrow();
            });
        });
    });
});

describe("pixel dithering", () => {
    it("preserves exact palette colors with quantization disabled", () => {
        const output = ditherIndices([black, white, white, black], 2, 2, [black, white], "none");
        expect([...output]).toEqual([0, 1, 1, 0]);
        const rgba = indicesToRgba(output, [black, white]);
        expect([...rgba.slice(0, 4)]).toEqual([0, 0, 0, 255]);
        expect([...rgba.slice(4, 8)]).toEqual([255, 255, 255, 255]);
    });

    it("produces deterministic bounded ordered and error-diffused indices", () => {
        const width = 16;
        const height = 16;
        const pixels = Array.from({ length: width * height }, (_, index) => {
            const channel = Math.round((index / (width * height - 1)) * 255);
            return { r: channel, g: channel, b: channel };
        });
        const bayer = ditherIndices(pixels, width, height, [black, white], "bayer4");
        const bayerAgain = ditherIndices(pixels, width, height, [black, white], "bayer4");
        const floyd = ditherIndices(pixels, width, height, [black, white], "floyd-steinberg");
        expect([...bayer]).toEqual([...bayerAgain]);
        expect([...bayer, ...floyd].every((index) => index === 0 || index === 1)).toBe(true);
        expect([...bayer]).not.toEqual([...floyd]);
        expect(pixels[0]).toEqual({ r: 0, g: 0, b: 0 });
    });

    it("rejects invalid dimensions and palette sizes", () => {
        expect(() => ditherIndices([], 0, 2, [black], "none")).toThrow(
            "Invalid dithering dimensions"
        );
        expect(() => ditherIndices([black], 2, 2, [black], "none")).toThrow(
            "Invalid dithering dimensions"
        );
        expect(() => ditherIndices([black], 1, 1, [], "none")).toThrow("Invalid palette size");
        expect(() =>
            ditherIndices(
                [black],
                1,
                1,
                Array.from({ length: 257 }, () => black),
                "none"
            )
        ).toThrow("Invalid palette size");
    });
});
