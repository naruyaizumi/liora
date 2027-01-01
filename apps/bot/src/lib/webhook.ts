/**
 * @file GitHub App webhook receiver for Liora development notifications
 * @module lib/webhook
 * @description Validates GitHub repository_dispatch deliveries and forwards
 * existing CI and release notifications to WhatsApp.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import type { IncomingMessage, Server } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { URLSearchParams } from "node:url";
import type { LioraSocket } from "../types/index.ts";

const MAX_BODY = 25 * 1024 * 1024;
const PORT = 3000;
const EVENT_TYPE = "liora_notification";
const DELIVERY_CACHE_SIZE = 200;
const JIDS = ["120363430944108991@g.us", "120363427190001576@g.us", "160409143267516@lid"];

const JOBS: Record<string, string> = {
    eslint: "Code Quality",
    static: "Static Checks",
    test: "Tests",
    shell: "ShellCheck",
    workflows: "Workflow Lint",
    "dependency-review": "Dependency Review",
    "dependency-audit": "Dependency Audit",
    osv: "OSV Scanner",
    gitleaks: "Gitleaks",
    "trivy-scan": "Security Scan",
    codeql: "Code Analysis",
    "check-version": "Version Check",
    verify: "Release Verification",
    "create-release": "Publish Release",
};

const STATUS: Record<string, string> = {
    success: "✓ Passed",
    failure: "✗ Failed",
    cancelled: "⊘ Cancelled",
    skipped: "○ Skipped",
};

const FLAGS: Record<string, string> = {
    added: "+",
    modified: "~",
    removed: "-",
    renamed: "→",
};

interface JobState {
    result?: string;
    outputs?: {
        findings?: string | number;
        detail?: string;
    };
}

interface JobTiming {
    name: string;
    seconds?: number;
    failed?: string[];
}

interface Commit {
    id?: string;
    message?: string;
    author?: string;
}

interface ChangedFile {
    name?: string;
    status?: string;
    add?: string | number;
    del?: string | number;
}

interface Release {
    body?: string;
    url?: string;
}

interface WebhookPayload {
    kind?: string;
    version?: string;
    repo?: string;
    branch?: string;
    sha?: string;
    actor?: string;
    number?: string | number;
    time?: string;
    forced?: boolean;
    run?: string;
    compare?: string;
    commits?: Commit[];
    files?: ChangedFile[];
    jobs?: Record<string, JobState>;
    timing?: JobTiming[];
    release?: Release | null;
}

type GetSocket = () => LioraSocket | null | undefined;

const seen = new Set<string>();
let queue = Promise.resolve();

function verify(secret: string, body: Buffer, signature = ""): boolean {
    const expected = Buffer.from(
        `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`
    );
    const received = Buffer.from(signature);

    return expected.length === received.length && timingSafeEqual(expected, received);
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
    const chunks: Buffer[] = [];
    let size = 0;

    for await (const chunk of req) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
        size += buffer.length;

        if (size > MAX_BODY) {
            throw new Error("Payload too large");
        }

        chunks.push(buffer);
    }

    return Buffer.concat(chunks);
}

function header(req: IncomingMessage, name: string): string {
    const value = req.headers[name];
    return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePayload(body: Buffer, contentType: string): unknown {
    if (contentType === "application/json") {
        return JSON.parse(body.toString("utf8")) as unknown;
    }

    if (contentType === "application/x-www-form-urlencoded") {
        const payload = new URLSearchParams(body.toString("utf8")).get("payload");
        if (!payload) throw new Error("Missing payload");
        return JSON.parse(payload) as unknown;
    }

    throw new Error("Unsupported content type");
}

function notificationPayload(value: unknown, repo: string): WebhookPayload | undefined {
    if (!isRecord(value) || value.repo !== repo) return undefined;
    if (value.kind !== "ci" && value.kind !== "release") return undefined;

    if (
        (value.commits !== undefined && !Array.isArray(value.commits)) ||
        (value.files !== undefined && !Array.isArray(value.files)) ||
        (value.timing !== undefined && !Array.isArray(value.timing)) ||
        (value.jobs !== undefined && !isRecord(value.jobs)) ||
        (value.release !== undefined && value.release !== null && !isRecord(value.release))
    ) {
        return undefined;
    }

    return value as unknown as WebhookPayload;
}

function dispatchPayload(value: unknown, repo: string): WebhookPayload | undefined {
    if (!isRecord(value) || value.action !== EVENT_TYPE) return undefined;
    if (typeof value.branch !== "string") return undefined;
    if (!isRecord(value.repository) || value.repository.full_name !== repo) return undefined;
    if (!isRecord(value.client_payload)) return undefined;

    return notificationPayload(value.client_payload.notification, repo);
}

function clean(text: unknown = ""): string {
    return String(text ?? "")
        .replace(/\p{Extended_Pictographic}/gu, "")
        .replace(/\p{Regional_Indicator}/gu, "")
        .replace(/[\u{1F3FB}-\u{1F3FF}]/gu, "")
        .replace(/\u200d/g, "")
        .replace(/\ufe0f/g, "")
        .replace(/\u20e3/g, "")
        .replace(/`/g, "")
        .replace(/[^\S\n]+/g, " ")
        .trim();
}

function duration(seconds: unknown = 0): string {
    const value = Math.max(0, Math.floor(Number(seconds) || 0));

    return value >= 60 ? `${Math.floor(value / 60)}m ${value % 60}s` : `${value}s`;
}

function lines(text: unknown = "", prefix = "  ↳ "): string[] {
    return String(text ?? "")
        .split("\n")
        .filter((line) => line.trim())
        .flatMap((line) => {
            const cleaned = clean(line);
            return cleaned ? [`${prefix}${cleaned}`] : [];
        });
}

function section(title: string, content: string[] = []): string[] {
    if (!content.length) return [];

    return ["", `◆ *${title}*`, ...content];
}

function formatTime(time?: string): string {
    if (!time) return "-";

    const date = new Date(time);

    if (Number.isNaN(date.getTime())) return "-";

    return date.toLocaleString("en-US", {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZoneName: "short",
    });
}

function pipeline(jobs: Record<string, JobState>, timing: JobTiming[] = []): string[] {
    return Object.entries(jobs).flatMap(([id, job]) => {
        const name = JOBS[id] ?? id;
        const info = timing.find((item) => item.name === name);
        const findings = Number(job.outputs?.findings) || 0;
        let status = STATUS[job.result ?? ""] ?? "? Unknown";

        if (job.result === "success" && findings > 0) {
            status = "! Findings available";
        }

        const durationText = info ? ` · ${duration(info.seconds)}` : "";
        const result = [`${status}  *${clean(name)}*${durationText}`];

        if (findings > 0) {
            result.push(`  ↳ ${findings} finding${findings === 1 ? "" : "s"} found`);
        }

        result.push(...lines(job.outputs?.detail ?? ""));

        for (const step of info?.failed ?? []) {
            result.push(`  ↳ Failed step: ${clean(step)}`);
        }

        return result;
    });
}

function commitLog(commits: Commit[] = []): string[] {
    const ordered = [...commits].reverse();

    return ordered.flatMap((commit, index) => {
        const last = index === ordered.length - 1;
        const branch = last ? "└" : "├";
        const prefix = last ? " " : "│";
        const [title, ...body] = (commit.message ?? "")
            .split("\n")
            .filter((line) => line.trim() && !/^co-authored-by:/i.test(line));

        return [
            `${branch} *${clean(title) || "No message"}*`,
            `${prefix}  \`${clean(commit.id)}\``,
            ...body.map((line) => `${prefix}  ${clean(line)}`),
            `${prefix}  ↳ ${clean(commit.author ?? "Unknown")}`,
        ];
    });
}

function fileLog(files: ChangedFile[] = []): string[] {
    if (!files.length) {
        return ["No file changes."];
    }

    const sum = (key: "add" | "del") =>
        files.reduce((total, file) => total + (Number(file[key]) || 0), 0);

    const result = [
        `*${files.length} files changed*`,
        `+${sum("add")} additions  ·  -${sum("del")} deletions`,
    ];
    for (const [index, file] of files.entries()) {
        const last = index === files.length - 1;
        const prefix = last ? "└" : "├";

        result.push(`${prefix} ${FLAGS[file.status ?? ""] ?? "?"} \`${clean(file.name)}\``);
        result.push(`${last ? " " : "│"}  +${Number(file.add) || 0} -${Number(file.del) || 0}`);
    }

    return result;
}

function countJobs(jobs: Record<string, JobState>) {
    const entries = Object.values(jobs);

    return {
        total: entries.length,
        passed: entries.filter((job) => job.result === "success").length,
        failed: entries.filter((job) =>
            ["failure", "timed_out", "action_required"].includes(job.result ?? "")
        ).length,
        cancelled: entries.filter((job) => job.result === "cancelled").length,
        skipped: entries.filter((job) => job.result === "skipped").length,
        findings: entries.reduce((total, job) => total + (Number(job.outputs?.findings) || 0), 0),
    };
}

function getSummary(jobs: Record<string, JobState>) {
    const counts = countJobs(jobs);
    const failed = counts.failed > 0;
    const cancelled = counts.cancelled > 0;
    const warned = counts.findings > 0;
    const skipped = counts.skipped > 0;

    if (failed) {
        return {
            status: "FAILED",
            symbol: "✗",
            message: "One or more checks failed and need review.",
        };
    }

    if (cancelled) {
        return {
            status: "CANCELLED",
            symbol: "⊘",
            message: "The check run was cancelled before completion.",
        };
    }

    if (warned) {
        return {
            status: "WARNING",
            symbol: "!",
            message: "Checks completed, but findings are present.",
        };
    }

    if (skipped) {
        return {
            status: "PASSED WITH SKIPS",
            symbol: "✓",
            message: "The update completed with some checks skipped.",
        };
    }

    return {
        status: "PASSED",
        symbol: "✓",
        message: "All checks completed successfully.",
    };
}

function format(data: WebhookPayload): string {
    const {
        kind,
        version,
        repo,
        branch,
        sha,
        actor,
        number,
        time,
        forced,
        run,
        compare,
        commits = [],
        files = [],
        jobs = {},
        timing = [],
        release,
    } = data;
    const isRelease = kind === "release";
    const summary = getSummary(jobs);
    const counts = countJobs(jobs);
    const notes = (release?.body ?? "")
        .split("\n")
        .map((line) => clean(line))
        .filter(Boolean);
    const heading = isRelease
        ? `LIORA | RELEASE v${version ?? "unknown"}`
        : `LIORA | DEVELOPMENT UPDATE #${number ?? "unknown"}`;
    const result = [
        `◆ *${heading}*`,
        "━━━━━━━━━━━━━━━━━━━━",
        "",
        `${summary.symbol} *${summary.status}*`,
        `_${summary.message}_`,
        "",
        "◆ INFORMATION",
        `├ Checks   : ${counts.passed}/${counts.total} passed · ${counts.failed} failed`,
        `├ Other    : ${counts.skipped} skipped · ${counts.cancelled} cancelled · ${counts.findings} findings`,
        `├ Project  : ${clean(repo)}`,
        `├ Branch   : ${clean(branch)}${forced ? " (! Force Push)" : ""}`,
        `├ Commit   : ${clean(sha)}`,
        `├ Author   : ${clean(actor)}`,
        `└ Time    : ${formatTime(time)}`,
        ...section(`PROJECT CHECKS (${counts.total})`, pipeline(jobs, timing)),
        ...(isRelease
            ? section(
                  "WHAT'S NEW",
                  notes.length
                      ? notes.map(
                            (note, index) => `${index === notes.length - 1 ? "└" : "├"} ${note}`
                        )
                      : ["No release notes available."]
              )
            : section(
                  `LATEST COMMITS (${commits.length})`,
                  commits.length ? commitLog(commits) : ["No commit information available."]
              )),
        ...section(`FILE CHANGES (${files.length})`, fileLog(files)),
        "",
        "━━━━━━━━━━━━━━━━━━━━",
        "Thank you for following Liora's development.",
    ];
    const links =
        isRelease && release?.url
            ? ["◆ Release Notes", release.url]
            : ["◆ Run Details", run ?? "-", "", "◆ Change Comparison", compare ?? "-"];

    return [...result, "", ...links].join("\n");
}

async function deliver(getSock: GetSocket, jids: string[], message: string): Promise<void> {
    for (const jid of jids) {
        let delivered = false;

        for (let attempt = 0; attempt < 6; attempt++) {
            try {
                const sock = getSock();

                if (!sock?.user) {
                    throw new Error("Socket not ready");
                }

                await sock.sendMessage(jid, { text: message });
                delivered = true;
                break;
            } catch (error) {
                if (attempt === 5) {
                    console.error(
                        `[webhook] Failed to send to ${jid}:`,
                        error instanceof Error ? error.message : String(error)
                    );
                    break;
                }

                await sleep(2000 * 2 ** attempt);
            }
        }

        if (!delivered) {
            console.error(`[webhook] Delivery exhausted for ${jid}`);
        }
    }
}

export function startWebhook(getSock: GetSocket): Server | undefined {
    const secret = process.env.GITHUB_WEBHOOK_SECRET?.trim();

    if (!secret) return undefined;

    const repo = process.env.GITHUB_REPOSITORY || "naruyaizumi/liora";
    const server = createServer(async (req, res) => {
        const reply = (status: number) => res.writeHead(status).end();

        try {
            if (req.url !== "/webhook/github") {
                reply(404);
                return;
            }

            if (req.method !== "POST") {
                reply(405);
                return;
            }

            const contentType = header(req, "content-type").split(";", 1)[0].trim().toLowerCase();
            if (
                contentType !== "application/json" &&
                contentType !== "application/x-www-form-urlencoded"
            ) {
                reply(415);
                return;
            }

            const body = await readBody(req);
            const signature = header(req, "x-hub-signature-256");

            if (!verify(secret, body, signature)) {
                reply(401);
                return;
            }

            const event = header(req, "x-github-event");
            const delivery = header(req, "x-github-delivery");

            if (!event || !delivery) {
                reply(400);
                return;
            }

            if (seen.has(delivery)) {
                reply(204);
                return;
            }

            const payload = parsePayload(body, contentType);

            if (event === "ping") {
                reply(204);
                return;
            }

            if (event !== "repository_dispatch") {
                reply(204);
                return;
            }

            const data = dispatchPayload(payload, repo);
            if (!data) {
                reply(204);
                return;
            }

            const message = format(data);

            seen.add(delivery);
            if (seen.size > DELIVERY_CACHE_SIZE) {
                const oldest = seen.values().next().value;
                if (oldest) seen.delete(oldest);
            }

            reply(202);
            queue = queue
                .then(() => deliver(getSock, JIDS, message))
                .catch((error: unknown) => {
                    seen.delete(delivery);
                    console.error(
                        "[webhook]",
                        error instanceof Error ? error.message : String(error)
                    );
                });
        } catch (error) {
            console.error("[webhook]", error instanceof Error ? error.message : String(error));

            if (!res.headersSent) {
                const message = error instanceof Error ? error.message : "";
                reply(
                    message === "Payload too large"
                        ? 413
                        : message === "Unsupported content type"
                          ? 415
                          : 400
                );
            }
        }
    });

    server.requestTimeout = 10_000;
    server.headersTimeout = 10_000;
    server.on("error", (error: Error) => {
        console.error("[webhook]", error.message);
    });
    server.listen(PORT, "127.0.0.1");

    return server;
}
