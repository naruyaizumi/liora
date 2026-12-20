/**
 * @file Media conversion utility
 * @module lib/converter
 * @description FFmpeg based converters: images, GIFs and videos to WebP stickers (with EXIF
 * metadata), and audio extraction from audio or video to Opus (OGG) or MP3. Uses local FFmpeg only.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import webp from "node-webpmux";
import { fileTypeFromBuffer } from "file-type";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const FFMPEG_TIMEOUT_MS = 120_000;
const TOTAL_BUDGET_MS = 150_000;
const MAX_STATIC_BYTES = 100 * 1024;
const MAX_ANIMATED_BYTES = 500 * 1024;

const STATIC_STEPS = [90, 75, 60, 45, 30].map((quality) => ({ quality, size: 512 }));

const ANIMATED_STEPS = [
    { quality: 60, fps: 12, size: 512 },
    { quality: 45, fps: 12, size: 384 },
    { quality: 35, fps: 10, size: 320 },
    { quality: 25, fps: 8, size: 256 },
];

const AUDIO_FORMATS = {
    opus: { file: "output.ogg", codec: "libopus", bitrate: "48k", channels: 1, rate: 48000 },
    mp3: { file: "output.mp3", codec: "libmp3lame", bitrate: "128k", channels: 2, rate: 44100 },
};

const isWebp = (buf) =>
    buf.length > 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP";

async function ffmpeg(buffer, outName, args, timeoutMs = FFMPEG_TIMEOUT_MS) {
    const dir = await mkdtemp(join(tmpdir(), "liora-"));
    const input = join(dir, "input");
    const output = join(dir, outName);

    try {
        await writeFile(input, buffer);

        await new Promise((resolve, reject) => {
            const proc = spawn(
                "ffmpeg",
                ["-nostdin", "-y", "-hide_banner", "-loglevel", "error", "-i", input, ...args, output],
                { stdio: ["ignore", "ignore", "pipe"] }
            );

            const stderr = [];
            let timedOut = false;

            const timer = setTimeout(() => {
                timedOut = true;
                proc.kill("SIGKILL");
            }, timeoutMs);

            proc.stderr.on("data", (chunk) => stderr.push(chunk));

            proc.on("error", (error) => {
                clearTimeout(timer);
                reject(
                    new Error(
                        error.code === "ENOENT"
                            ? "FFmpeg is not installed"
                            : `Failed to start FFmpeg: ${error.message}`
                    )
                );
            });

            proc.on("close", (code, signal) => {
                clearTimeout(timer);
                const tail = Buffer.concat(stderr).toString().trim().slice(-200);

                if (code === 0) return resolve();
                if (timedOut) {
                    return reject(
                        new Error(`FFmpeg timed out after ${Math.round(timeoutMs / 1000)}s ${tail}`.trim())
                    );
                }
                if (signal) {
                    return reject(
                        new Error(`FFmpeg was killed by ${signal} (out of memory?) ${tail}`.trim())
                    );
                }
                const error = new Error(`FFmpeg failed: ${tail}`);
                error.stderr = Buffer.concat(stderr).toString();
                reject(error);
            });
        });

        return await readFile(output);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
}

async function extractAudio(buffer, format, options = {}) {
    const { maxSeconds = 0, optional = false, bitrate, timeoutMs } = options;
    const spec = AUDIO_FORMATS[format];

    try {
        return await ffmpeg(
            buffer,
            spec.file,
            [
                "-vn",
                "-map",
                "0:a:0",
                ...(maxSeconds > 0 ? ["-t", String(maxSeconds)] : []),
                "-c:a",
                spec.codec,
                "-b:a",
                bitrate || spec.bitrate,
                "-ac",
                String(spec.channels),
                "-ar",
                String(spec.rate),
            ],
            timeoutMs
        );
    } catch (e) {
        if (/matches no streams/i.test(e.stderr || e.message)) {
            if (optional) return null;
            throw new Error("No audio track found");
        }
        throw e;
    }
}

export const toOpus = (buffer, options = {}) =>
    extractAudio(buffer, "opus", { maxSeconds: 0, ...options });

export const toMp3 = (buffer, options = {}) => extractAudio(buffer, "mp3", options);

export async function toWebp(buffer, options = {}) {
    const {
        animated = false,
        quality = 90,
        fps = 15,
        size = 512,
        maxDuration = 10,
        timeoutMs,
    } = options;

    const filters = [
        ...(animated ? [`fps=${fps}`] : []),
        `scale=${size}:${size}:force_original_aspect_ratio=decrease`,
        "format=rgba",
        `pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`,
    ].join(",");

    return ffmpeg(
        buffer,
        "output.webp",
        [
            ...(animated ? ["-t", String(maxDuration)] : ["-frames:v", "1"]),
            "-vf",
            filters,
            "-c:v",
            animated ? "libwebp_anim" : "libwebp",
            "-lossless",
            "0",
            "-compression_level",
            "4",
            "-q:v",
            String(quality),
            ...(animated ? ["-loop", "0"] : []),
            "-an",
        ],
        timeoutMs
    );
}

export const imageToWebp = (buffer, options = {}) => toWebp(buffer, { quality: options.quality });

export const videoToWebp = (buffer, options = {}) =>
    toWebp(buffer, { animated: true, fps: options.fps, maxDuration: options.maxDuration });

export async function addExif(webpBuffer, metadata = {}) {
    if (!Buffer.isBuffer(webpBuffer)) {
        throw new Error("Input must be a WebP Buffer");
    }

    if (!isWebp(webpBuffer)) {
        throw new Error("Not a valid WebP");
    }

    const img = new webp.Image();

    const exifData = {
        "sticker-pack-id": metadata.packId || `liora-${Date.now()}`,
        "sticker-pack-name": metadata.packName || "Liora",
        "sticker-pack-publisher": metadata.packPublish || "© Naruya Izumi",
        "android-app-store-link":
            metadata.androidApp || "https://play.google.com/store/apps/details?id=com.whatsapp",
        "ios-app-store-link":
            metadata.iOSApp || "https://apps.apple.com/app/whatsapp-messenger/id310633997",
        emojis: metadata.emojis || ["😋", "😎", "🤣"],
        "is-avatar-sticker": metadata.isAvatar || 0,
    };

    const exifAttr = Buffer.from([
        0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
    ]);

    const jsonBuffer = Buffer.from(JSON.stringify(exifData), "utf-8");
    const exif = Buffer.concat([exifAttr, jsonBuffer]);

    exif.writeUIntLE(jsonBuffer.length, 14, 4);

    await img.load(webpBuffer);
    img.exif = exif;

    return await img.save(null);
}

export async function sticker(buffer, options = {}) {
    if (!Buffer.isBuffer(buffer)) {
        throw new Error("Input must be a Buffer");
    }

    if (buffer.length === 0) {
        throw new Error("Empty buffer");
    }

    const meta = {
        packName: options.packName,
        packPublish: options.authorName,
        emojis: options.emojis,
    };

    const mime = (await fileTypeFromBuffer(buffer))?.mime || "";

    if (mime === "image/webp") return addExif(buffer, meta);

    const animated = mime.startsWith("video/") || mime === "image/gif" || mime === "image/apng";
    const steps = animated ? ANIMATED_STEPS : STATIC_STEPS;
    const limit = animated ? MAX_ANIMATED_BYTES : MAX_STATIC_BYTES;

    const startedAt = Date.now();
    let out;

    for (let i = 0; i < steps.length; i++) {
        const elapsed = Date.now() - startedAt;
        const remaining = TOTAL_BUDGET_MS - elapsed;
        if (i > 0 && remaining < 10_000) break;

        const step = elapsed > TOTAL_BUDGET_MS / 3 ? steps[steps.length - 1] : steps[i];

        out = await toWebp(buffer, {
            animated,
            maxDuration: options.maxDuration || 10,
            quality: Math.min(step.quality, options.quality ?? 100),
            fps: Math.min(step.fps ?? 15, options.fps ?? 60),
            size: step.size,
            timeoutMs: Math.min(FFMPEG_TIMEOUT_MS, Math.max(remaining, 10_000)),
        });

        if (out.length <= limit || step === steps[steps.length - 1]) break;
    }

    return addExif(out, meta);
}
