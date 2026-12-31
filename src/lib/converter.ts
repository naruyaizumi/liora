/**
 * @file Media conversion utility
 * @module lib/converter
 * @description FFmpeg based converters working on files and streams with strict process ordering:
 * images, GIFs and videos to WebP stickers (with EXIF metadata), and audio/video transcoding.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { spawn } from "node:child_process";
import type { ChildProcessByStdio } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdtemp, open, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";
import type { FileTypeResult } from "file-type";

const FFMPEG_TIMEOUT_MS = 120_000;
const TOTAL_BUDGET_MS = 150_000;
const DOWNLOAD_TIMEOUT_MS = 180_000;
const MAX_INPUT_BYTES = 100 * 1024 * 1024;
const MAX_STATIC_BYTES = 100 * 1024;
const MAX_ANIMATED_BYTES = 500 * 1024;
const MAX_STDERR_BYTES = 4096;
const MAX_PENDING_JOBS = 20;
const TMP_ROOT = process.env.LIORA_TMP || tmpdir();

interface Step {
    quality: number;
    size: number;
    fps?: number;
}

const STATIC_STEPS: Step[] = [90, 75, 60, 45, 30].map((quality) => ({ quality, size: 512 }));

const ANIMATED_STEPS: Step[] = [
    { quality: 60, fps: 12, size: 512 },
    { quality: 45, fps: 12, size: 384 },
    { quality: 35, fps: 10, size: 320 },
    { quality: 25, fps: 8, size: 256 },
];

const AUDIO_FORMATS = {
    opus: { file: "output.ogg", codec: "libopus", bitrate: "48k", channels: 1, rate: 48000 },
    mp3: { file: "output.mp3", codec: "libmp3lame", bitrate: "128k", channels: 2, rate: 44100 },
} as const;

type AudioFormat = keyof typeof AUDIO_FORMATS;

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

let webpModule: Promise<typeof import("node-webpmux").default> | undefined;
let fileTypeModule: Promise<typeof import("file-type")> | undefined;

const loadWebp = () => (webpModule ??= import("node-webpmux").then((mod) => mod.default));
const loadFileType = () => (fileTypeModule ??= import("file-type"));

export function createLimiter(
    concurrency: number,
    maxPending = Infinity
): <T>(task: () => Promise<T>) => Promise<T> {
    const waiting: (() => void)[] = [];
    let active = 0;

    return async <T>(task: () => Promise<T>): Promise<T> => {
        if (active < concurrency) {
            active++;
        } else {
            if (waiting.length >= maxPending) throw new Error("Server is busy, try again later");
            await new Promise<void>((resolve) => waiting.push(resolve));
        }

        try {
            return await task();
        } finally {
            const next = waiting.shift();
            if (next) next();
            else active--;
        }
    };
}

type FfmpegProcess = ChildProcessByStdio<null, null, Readable>;

const jobSlot = createLimiter(1, MAX_PENDING_JOBS);
const ffmpegSlot = createLimiter(1);
const running = new Set<FfmpegProcess>();

process.once("exit", () => {
    for (const proc of running) proc.kill("SIGKILL");
});

export async function withWorkspace<T>(task: (dir: string) => Promise<T>): Promise<T> {
    const dir = await mkdtemp(join(TMP_ROOT, "liora-"));

    try {
        return await task(dir);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
}

export const runJob = <T>(task: (dir: string) => Promise<T>): Promise<T> =>
    jobSlot(() => withWorkspace(task));

const MEDIA_TYPES = [
    "imageMessage",
    "videoMessage",
    "audioMessage",
    "documentMessage",
    "stickerMessage",
    "ptvMessage",
] as const;

type MediaType = (typeof MEDIA_TYPES)[number];

export interface MediaHit {
    type: MediaType;
    content: Record<string, unknown> & { fileLength?: unknown };
}

export function findMedia(node: unknown, depth = 0): MediaHit | null {
    if (!node || typeof node !== "object" || ArrayBuffer.isView(node) || depth > 5) return null;
    const record = node as Record<string, unknown>;
    for (const type of MEDIA_TYPES) {
        if (record[type]) {
            return { type, content: record[type] as MediaHit["content"] };
        }
    }
    for (const [key, value] of Object.entries(record)) {
        if (key === "quotedMessage") continue;
        const hit = findMedia(value, depth + 1);
        if (hit) return hit;
    }
    return null;
}

/** Media input: a file path, a Buffer, or a readable stream. */
export type MediaInput = string | Buffer | Readable;

export async function saveTo(
    data: Buffer | Readable,
    file: string,
    maxBytes = MAX_INPUT_BYTES
): Promise<string> {
    const tooLarge = () => new Error(`Media exceeds ${Math.round(maxBytes / 1048576)} MB`);

    if (Buffer.isBuffer(data)) {
        if (data.length > maxBytes) throw tooLarge();
        await writeFile(file, data);
        return file;
    }

    let total = 0;

    await pipeline(
        data,
        async function* (source: Readable) {
            for await (const chunk of source) {
                const buf = chunk as Buffer;
                total += buf.length;
                if (total > maxBytes) throw tooLarge();
                yield buf;
            }
        },
        createWriteStream(file),
        { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) }
    );

    return file;
}

const materialize = (input: MediaInput, dir: string): Promise<string> =>
    typeof input === "string"
        ? Promise.resolve(input)
        : saveTo(input as Buffer | Readable, join(dir, "input"));

export async function sniff(file: string): Promise<FileTypeResult | undefined> {
    const { fileTypeFromFile } = await loadFileType();
    return fileTypeFromFile(file);
}

interface FfmpegError extends Error {
    stderr?: string;
    code?: string;
}

const runFfmpeg = (
    input: string,
    output: string,
    args: string[],
    timeoutMs = FFMPEG_TIMEOUT_MS
): Promise<void> =>
    ffmpegSlot(
        () =>
            new Promise<void>((resolve, reject) => {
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
                let spawnError: (Error & { code?: string }) | undefined;
                let timedOut = false;

                const timer = setTimeout(() => {
                    timedOut = true;
                    proc.kill("SIGKILL");
                }, timeoutMs);

                proc.stderr.on("data", (chunk: Buffer) => {
                    stderr = Buffer.concat([stderr, chunk]).subarray(-MAX_STDERR_BYTES);
                });

                proc.on("error", (error: Error & { code?: string }) => {
                    spawnError = error;
                });

                proc.on("close", (code, signal) => {
                    clearTimeout(timer);
                    running.delete(proc);

                    const log = stderr.toString().trim();
                    const tail = log.slice(-200);
                    let message: string;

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

                    const err = new Error(message.trim()) as FfmpegError;
                    err.stderr = log;
                    reject(err);
                });
            })
    );

interface TranscodeOptions {
    output?: string;
    timeoutMs?: number;
}

const transcode = (
    input: MediaInput,
    name: string,
    args: string[],
    { output, timeoutMs }: TranscodeOptions = {}
): Promise<string | Buffer> =>
    withWorkspace(async (dir) => {
        const source = await materialize(input, dir);
        const target = output ?? join(dir, name);

        await runFfmpeg(source, target, args, timeoutMs);

        return output ?? (await readFile(target));
    });

interface AudioOptions extends TranscodeOptions {
    maxSeconds?: number;
    optional?: boolean;
    bitrate?: string;
}

async function extractAudio(
    input: MediaInput,
    format: AudioFormat,
    options: AudioOptions = {}
): Promise<string | Buffer | null> {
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
        const err = e as FfmpegError;
        if (/matches no streams/i.test(err.stderr || err.message)) {
            if (optional) return null;
            throw new Error("No audio track found", { cause: e });
        }
        throw e;
    }
}

export const toOpus = (input: MediaInput, options: AudioOptions = {}) =>
    extractAudio(input, "opus", { maxSeconds: 30, ...options });

export const toMp3 = (input: MediaInput, options: AudioOptions = {}) =>
    extractAudio(input, "mp3", options);

export const toMp4 = (input: MediaInput, options: TranscodeOptions = {}) =>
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

export interface GifOptions extends TranscodeOptions {
    maxSeconds?: number;
    fps?: number;
    width?: number;
}

export const toGif = (input: MediaInput, options: GifOptions = {}) => {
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

interface PtvOptions extends TranscodeOptions {
    maxSeconds?: number;
    size?: number;
}

export const toPtv = (input: MediaInput, options: PtvOptions = {}) => {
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

export interface WebpOptions extends TranscodeOptions {
    animated?: boolean;
    quality?: number;
    fps?: number;
    size?: number;
    maxDuration?: number;
}

export function toWebp(input: MediaInput, options: WebpOptions = {}) {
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

export const imageToWebp = (input: MediaInput, options: WebpOptions = {}) =>
    toWebp(input, { quality: options.quality });

export const videoToWebp = (input: MediaInput, options: WebpOptions = {}) =>
    toWebp(input, { animated: true, fps: options.fps, maxDuration: options.maxDuration });

async function isWebp(input: string | Buffer): Promise<boolean> {
    let head: Buffer = Buffer.isBuffer(input) ? input : Buffer.alloc(0);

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

interface ExifMetadata {
    packId?: string;
    packName?: string;
    packPublish?: string;
    androidApp?: string;
    iOSApp?: string;
    emojis?: string[];
    isAvatar?: number;
}

export async function addExif(
    input: string | Buffer,
    metadata: ExifMetadata = {},
    output: string | null = null
): Promise<string | Buffer> {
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

    const saved = (await img.save(output ?? undefined)) as Buffer;
    return output ?? saved;
}

export interface StickerOptions extends WebpOptions {
    packName?: string;
    authorName?: string;
    emojis?: string[];
}

export async function sticker(
    input: string | Buffer,
    options: StickerOptions = {}
): Promise<string | Buffer> {
    if (typeof input !== "string" && !Buffer.isBuffer(input)) {
        throw new Error("Input must be a Buffer or file path");
    }

    const meta: ExifMetadata = {
        packName: options.packName,
        packPublish: options.authorName,
        emojis: options.emojis,
    };

    return withWorkspace(async (dir) => {
        const source = await materialize(input, dir);
        if (!(await stat(source)).size) throw new Error("Empty media");

        const target = options.output ?? join(dir, "sticker.webp");
        const result = async (): Promise<string | Buffer> =>
            options.output ?? (await readFile(target));
        const mime = (await sniff(source))?.mime || "";

        if (mime === "image/webp") {
            await addExif(source, meta, target);
            return result();
        }

        const animated = mime.startsWith("video/") || mime === "image/gif" || mime === "image/apng";
        const steps = animated ? ANIMATED_STEPS : STATIC_STEPS;
        const limit = animated ? MAX_ANIMATED_BYTES : MAX_STATIC_BYTES;
        const raw = join(dir, "raw.webp");
        const startedAt = Date.now();
        const lastStep = steps[steps.length - 1];

        for (let i = 0; i < steps.length; i++) {
            const elapsed = Date.now() - startedAt;
            const remaining = TOTAL_BUDGET_MS - elapsed;
            if (i > 0 && remaining < 10_000) break;

            const step = elapsed > TOTAL_BUDGET_MS / 3 ? lastStep : steps[i];

            await toWebp(source, {
                output: raw,
                animated,
                maxDuration: options.maxDuration || 10,
                quality: Math.min(step.quality, options.quality ?? 100),
                fps: Math.min(step.fps ?? 15, options.fps ?? 60),
                size: step.size,
                timeoutMs: Math.min(FFMPEG_TIMEOUT_MS, Math.max(remaining, 10_000)),
            });

            if ((await stat(raw)).size <= limit || step === lastStep) break;
        }

        await addExif(raw, meta, target);
        return result();
    });
}
