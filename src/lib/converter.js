/**
 * @file Media conversion utility
 * @module lib/converter
 * @description FFmpeg based converters working on files and streams with strict process ordering:
 * images, GIFs and videos to WebP stickers (with EXIF metadata), and audio/video transcoding.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdtemp, open, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";

const FFMPEG_TIMEOUT_MS = 120_000;
const TOTAL_BUDGET_MS = 150_000;
const DOWNLOAD_TIMEOUT_MS = 180_000;
const MAX_INPUT_BYTES = 100 * 1024 * 1024;
const MAX_STATIC_BYTES = 100 * 1024;
const MAX_ANIMATED_BYTES = 500 * 1024;
const MAX_STDERR_BYTES = 4096;
const MAX_PENDING_JOBS = 20;
const TMP_ROOT = process.env.LIORA_TMP || tmpdir();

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

const H264_ARGS = [
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-preset",
    "veryfast",
    "-crf",
    "26",
    "-x264-params",
    "rc-lookahead=10",
    "-threads",
    "2",
    "-movflags",
    "+faststart",
];

let webpModule;
let fileTypeModule;

const loadWebp = () => (webpModule ??= import("node-webpmux").then((mod) => mod.default));
const loadFileType = () => (fileTypeModule ??= import("file-type"));

export const createLimiter = (concurrency, maxPending = Infinity) => {
    const waiting = [];
    let active = 0;

    return async (task) => {
        if (active < concurrency) {
            active++;
        } else {
            if (waiting.length >= maxPending) throw new Error("Server is busy, try again later");
            await new Promise((resolve) => waiting.push(resolve));
        }

        try {
            return await task();
        } finally {
            const next = waiting.shift();
            if (next) next();
            else active--;
        }
    };
};

const jobSlot = createLimiter(1, MAX_PENDING_JOBS);
const ffmpegSlot = createLimiter(1);
const running = new Set();

process.once("exit", () => {
    for (const proc of running) proc.kill("SIGKILL");
});

export async function withWorkspace(task) {
    const dir = await mkdtemp(join(TMP_ROOT, "liora-"));

    try {
        return await task(dir);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
}

export const runJob = (task) => jobSlot(() => withWorkspace(task));

const MEDIA_TYPES = [
    "imageMessage",
    "videoMessage",
    "audioMessage",
    "documentMessage",
    "stickerMessage",
    "ptvMessage",
];

export function findMedia(node, depth = 0) {
    if (!node || typeof node !== "object" || ArrayBuffer.isView(node) || depth > 5) return null;
    for (const type of MEDIA_TYPES) {
        if (node[type]) return { type, content: node[type] };
    }
    for (const [key, value] of Object.entries(node)) {
        if (key === "quotedMessage") continue;
        const hit = findMedia(value, depth + 1);
        if (hit) return hit;
    }
    return null;
}

export async function saveTo(data, file, maxBytes = MAX_INPUT_BYTES) {
    const tooLarge = () => new Error(`Media exceeds ${Math.round(maxBytes / 1048576)} MB`);

    if (Buffer.isBuffer(data)) {
        if (data.length > maxBytes) throw tooLarge();
        await writeFile(file, data);
        return file;
    }

    let total = 0;

    await pipeline(
        data,
        async function* (source) {
            for await (const chunk of source) {
                total += chunk.length;
                if (total > maxBytes) throw tooLarge();
                yield chunk;
            }
        },
        createWriteStream(file),
        { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) }
    );

    return file;
}

const materialize = (input, dir) =>
    typeof input === "string" ? input : saveTo(input, join(dir, "input"));

export async function sniff(file) {
    const { fileTypeFromFile } = await loadFileType();
    return fileTypeFromFile(file);
}

const runFfmpeg = (input, output, args, timeoutMs = FFMPEG_TIMEOUT_MS) =>
    ffmpegSlot(
        () =>
            new Promise((resolve, reject) => {
                const proc = spawn(
                    "ffmpeg",
                    [
                        "-nostdin",
                        "-y",
                        "-hide_banner",
                        "-loglevel",
                        "error",
                        "-filter_threads",
                        "1",
                        "-threads",
                        "1",
                        "-protocol_whitelist",
                        "file",
                        "-i",
                        input,
                        ...args,
                        output,
                    ],
                    { stdio: ["ignore", "ignore", "pipe"] }
                );

                running.add(proc);

                let stderr = Buffer.alloc(0);
                let spawnError;
                let timedOut = false;

                const timer = setTimeout(() => {
                    timedOut = true;
                    proc.kill("SIGKILL");
                }, timeoutMs);

                proc.stderr.on("data", (chunk) => {
                    stderr = Buffer.concat([stderr, chunk]).subarray(-MAX_STDERR_BYTES);
                });

                proc.on("error", (error) => {
                    spawnError = error;
                });

                proc.on("close", (code, signal) => {
                    clearTimeout(timer);
                    running.delete(proc);

                    const log = stderr.toString().trim();
                    const tail = log.slice(-200);
                    let message;

                    if (spawnError) {
                        message =
                            spawnError.code === "ENOENT"
                                ? "FFmpeg is not installed"
                                : `Failed to start FFmpeg: ${spawnError.message}`;
                    } else if (code === 0) {
                        return resolve();
                    } else if (timedOut) {
                        message = `FFmpeg timed out after ${Math.round(timeoutMs / 1000)}s ${tail}`;
                    } else if (signal) {
                        message = `FFmpeg was killed by ${signal} (out of memory?) ${tail}`;
                    } else {
                        message = `FFmpeg failed: ${tail}`;
                    }

                    reject(Object.assign(new Error(message.trim()), { stderr: log }));
                });
            })
    );

const transcode = (input, name, args, { output, timeoutMs } = {}) =>
    withWorkspace(async (dir) => {
        const source = await materialize(input, dir);
        const target = output ?? join(dir, name);

        await runFfmpeg(source, target, args, timeoutMs);

        return output ?? (await readFile(target));
    });

async function extractAudio(input, format, options = {}) {
    const { maxSeconds = 0, optional = false, bitrate } = options;
    const spec = AUDIO_FORMATS[format];

    try {
        return await transcode(
            input,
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
            options
        );
    } catch (e) {
        if (/matches no streams/i.test(e.stderr || e.message)) {
            if (optional) return null;
            throw new Error("No audio track found", { cause: e });
        }
        throw e;
    }
}

export const toOpus = (input, options = {}) =>
    extractAudio(input, "opus", { maxSeconds: 30, ...options });

export const toMp3 = (input, options = {}) => extractAudio(input, "mp3", options);

export const toMp4 = (input, options = {}) =>
    transcode(
        input,
        "output.mp4",
        [
            "-map",
            "0:v:0",
            "-map",
            "0:a:0?",
            "-vf",
            "scale=trunc(iw/2)*2:trunc(ih/2)*2",
            ...H264_ARGS,
            "-c:a",
            "aac",
            "-b:a",
            "128k",
        ],
        options
    );

export const toGif = (input, options = {}) => {
    const { maxSeconds = 10, fps = 15, width = 480 } = options;

    return transcode(
        input,
        "output.mp4",
        [
            "-t",
            String(maxSeconds),
            "-an",
            "-vf",
            `fps=${fps},scale='trunc(min(${width},iw)/2)*2':-2`,
            ...H264_ARGS,
        ],
        options
    );
};

export const toPtv = (input, options = {}) => {
    const { maxSeconds = 60, size = 480 } = options;

    return transcode(
        input,
        "output.mp4",
        [
            "-t",
            String(maxSeconds),
            "-map",
            "0:v:0",
            "-map",
            "0:a:0?",
            "-vf",
            `crop='min(iw,ih)':'min(iw,ih)',scale=${size}:${size}`,
            ...H264_ARGS,
            "-c:a",
            "aac",
            "-b:a",
            "96k",
        ],
        options
    );
};

export function toWebp(input, options = {}) {
    const { animated = false, quality = 90, fps = 15, size = 512, maxDuration = 10 } = options;

    const filters = [
        ...(animated ? [`fps=${fps}`] : []),
        `scale=${size}:${size}:force_original_aspect_ratio=decrease`,
        "format=rgba",
        `pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`,
    ].join(",");

    return transcode(
        input,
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
        options
    );
}

export const imageToWebp = (input, options = {}) => toWebp(input, { quality: options.quality });

export const videoToWebp = (input, options = {}) =>
    toWebp(input, { animated: true, fps: options.fps, maxDuration: options.maxDuration });

async function isWebp(input) {
    let head = input;

    if (typeof input === "string") {
        const handle = await open(input);
        try {
            head = Buffer.alloc(12);
            await handle.read(head, 0, 12, 0);
        } finally {
            await handle.close();
        }
    }

    return (
        head.length >= 12 &&
        head.toString("ascii", 0, 4) === "RIFF" &&
        head.toString("ascii", 8, 12) === "WEBP"
    );
}

export async function addExif(input, metadata = {}, output = null) {
    if (typeof input !== "string" && !Buffer.isBuffer(input)) {
        throw new Error("Input must be a WebP Buffer or file path");
    }

    if (!(await isWebp(input))) throw new Error("Not a valid WebP");

    const webp = await loadWebp();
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

    await img.load(input);
    img.exif = exif;

    const saved = await img.save(output);
    return output ?? saved;
}

export async function sticker(input, options = {}) {
    if (typeof input !== "string" && !Buffer.isBuffer(input)) {
        throw new Error("Input must be a Buffer or file path");
    }

    const meta = {
        packName: options.packName,
        packPublish: options.authorName,
        emojis: options.emojis,
    };

    return withWorkspace(async (dir) => {
        const source = await materialize(input, dir);
        if (!(await stat(source)).size) throw new Error("Empty media");

        const target = options.output ?? join(dir, "sticker.webp");
        const result = async () => options.output ?? (await readFile(target));
        const mime = (await sniff(source))?.mime || "";

        if (mime === "image/webp") {
            await addExif(source, meta, target);
            return result();
        }

        const animated =
            mime.startsWith("video/") || mime === "image/gif" || mime === "image/apng";
        const steps = animated ? ANIMATED_STEPS : STATIC_STEPS;
        const limit = animated ? MAX_ANIMATED_BYTES : MAX_STATIC_BYTES;
        const raw = join(dir, "raw.webp");
        const startedAt = Date.now();

        for (let i = 0; i < steps.length; i++) {
            const elapsed = Date.now() - startedAt;
            const remaining = TOTAL_BUDGET_MS - elapsed;
            if (i > 0 && remaining < 10_000) break;

            const step = elapsed > TOTAL_BUDGET_MS / 3 ? steps.at(-1) : steps[i];

            await toWebp(source, {
                output: raw,
                animated,
                maxDuration: options.maxDuration || 10,
                quality: Math.min(step.quality, options.quality ?? 100),
                fps: Math.min(step.fps ?? 15, options.fps ?? 60),
                size: step.size,
                timeoutMs: Math.min(FFMPEG_TIMEOUT_MS, Math.max(remaining, 10_000)),
            });

            if ((await stat(raw)).size <= limit || step === steps.at(-1)) break;
        }

        await addExif(raw, meta, target);
        return result();
    });
}
