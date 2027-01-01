import { ditherIndices, indicesToRgba } from "./dithering.js";
import type { DitherMethod } from "./dithering.js";
import { getPalette, hexToRgb } from "./palette.js";
import type { PixelPalette, Rgb } from "./palette.js";
import type { SpriteFrame } from "../mascot/types.js";

export interface PixelSceneOptions {
    palette: string;
    dither: DitherMethod;
    scale: number;
    time?: number;
    spriteImage?: HTMLImageElement;
    spriteFrame?: SpriteFrame;
}

const width = 96;
const height = 64;

function rectangle(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    color: string
) {
    context.fillStyle = color;
    context.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function isoTile(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    palette: PixelPalette,
    altitude = 0
) {
    context.fillStyle = palette.ground[2];
    context.beginPath();
    context.moveTo(x, y - 8 - altitude);
    context.lineTo(x + 16, y - altitude);
    context.lineTo(x, y + 8 - altitude);
    context.lineTo(x - 16, y - altitude);
    context.closePath();
    context.fill();
    context.fillStyle = palette.ground[1];
    context.beginPath();
    context.moveTo(x - 16, y - altitude);
    context.lineTo(x, y + 8 - altitude);
    context.lineTo(x, y + 12 - altitude);
    context.lineTo(x - 16, y + 4 - altitude);
    context.closePath();
    context.fill();
    context.fillStyle = palette.outline;
    context.beginPath();
    context.moveTo(x, y + 8 - altitude);
    context.lineTo(x + 16, y - altitude);
    context.lineTo(x + 16, y + 4 - altitude);
    context.lineTo(x, y + 12 - altitude);
    context.closePath();
    context.fill();
}

function drawScene(
    context: CanvasRenderingContext2D,
    palette: PixelPalette,
    time: number,
    spriteImage?: HTMLImageElement,
    spriteFrame?: SpriteFrame
) {
    const bands = 16;
    for (let index = 0; index < bands; index += 1) {
        const color =
            palette.sky[
                Math.min(palette.sky.length - 1, Math.floor((index / bands) * palette.sky.length))
            ];
        rectangle(context, 0, index * 3, width, 3, color);
    }
    rectangle(context, 0, 45, width, 19, palette.water[0]);
    for (let y = 47; y < 64; y += 4) {
        for (let x = y % 8; x < width; x += 12) rectangle(context, x, y, 7, 1, palette.water[1]);
    }
    for (let row = 0; row < 3; row += 1) {
        for (let column = 0; column < 5; column += 1) {
            isoTile(
                context,
                20 + column * 16 - row * 8,
                30 + row * 8 + column * 4,
                palette,
                row === 1 && column === 2 ? 5 : 0
            );
        }
    }
    rectangle(context, 46, 14, 5, 18, palette.outline);
    rectangle(context, 47, 15, 3, 16, palette.signal);
    rectangle(context, 42, 12, 13, 4, palette.outline);
    rectangle(context, 44, 13, 9, 2, palette.amber);
    rectangle(context, 67, 23, 4, 12, palette.outline);
    rectangle(context, 62, 18, 14, 6, palette.outline);
    rectangle(context, 64, 19, 10, 4, palette.mint);
    const bob = Math.floor(time / 400) % 2;
    if (spriteImage && spriteFrame) {
        context.imageSmoothingEnabled = false;
        context.drawImage(spriteImage, spriteFrame.x, spriteFrame.y, 16, 16, 28, 20 + bob, 16, 16);
    } else {
        rectangle(context, 30, 24 + bob, 10, 8, palette.outline);
        rectangle(context, 31, 25 + bob, 8, 6, palette.signal);
        rectangle(context, 32, 27 + bob, 2, 2, palette.paper);
        rectangle(context, 36, 27 + bob, 2, 2, palette.paper);
    }
    for (let index = 0; index < 12; index += 1) {
        const x = (index * 19 + Math.floor(time / 120)) % width;
        const y = 5 + ((index * 11) % 30);
        rectangle(context, x, y, 1, 1, index % 3 === 0 ? palette.amber : palette.paper);
    }
}

export function renderPixelScene(
    canvas: HTMLCanvasElement,
    options: PixelSceneOptions
): { colors: number; width: number; height: number } {
    const scale = Math.max(1, Math.min(8, Math.round(options.scale)));
    const palette = getPalette(options.palette);
    const buffer = document.createElement("canvas");
    buffer.width = width;
    buffer.height = height;
    const context = buffer.getContext("2d", { alpha: false });
    if (!context) throw new Error("Canvas 2D is unavailable");
    context.imageSmoothingEnabled = false;
    drawScene(context, palette, options.time ?? 0, options.spriteImage, options.spriteFrame);
    const image = context.getImageData(0, 0, width, height);
    const colors = [
        ...new Set([
            ...palette.sky,
            ...palette.ground,
            ...palette.water,
            palette.outline,
            palette.signal,
            palette.amber,
            palette.mint,
            palette.paper,
        ]),
    ].map(hexToRgb);
    const pixels: Rgb[] = [];
    for (let index = 0; index < image.data.length; index += 4) {
        pixels.push({ r: image.data[index], g: image.data[index + 1], b: image.data[index + 2] });
    }
    const indices = ditherIndices(pixels, width, height, colors, options.dither);
    const output = indicesToRgba(indices, colors);
    image.data.set(output);
    context.putImageData(image, 0, 0);
    canvas.width = width * scale;
    canvas.height = height * scale;
    const outputContext = canvas.getContext("2d", { alpha: false });
    if (!outputContext) throw new Error("Canvas 2D is unavailable");
    outputContext.imageSmoothingEnabled = false;
    outputContext.clearRect(0, 0, canvas.width, canvas.height);
    outputContext.drawImage(buffer, 0, 0, canvas.width, canvas.height);
    return { colors: colors.length, width: canvas.width, height: canvas.height };
}
