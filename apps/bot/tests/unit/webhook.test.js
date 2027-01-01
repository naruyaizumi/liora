import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createHmac } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { startWebhook } from "#lib/webhook";

const secret = "liora-webhook-test-secret";
const repo = "naruyaizumi/liora";
const previousSecret = process.env.GITHUB_WEBHOOK_SECRET;
const previousRepo = process.env.GITHUB_REPOSITORY;
const sent = [];
let server;

const socket = {
    user: { id: "bot" },
    sendMessage: async (jid, message) => {
        sent.push({ jid, text: message.text });
    },
};

const signature = (body) => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

const envelope = (clientPayload, repository = repo) => ({
    action: "liora_notification",
    branch: "main",
    client_payload: { notification: clientPayload },
    repository: { full_name: repository },
    sender: { login: "octocat" },
});

const ciPayload = {
    kind: "ci",
    repo,
    branch: "main",
    sha: "abcdef1",
    actor: "octocat",
    number: "42",
    time: "2026-01-01T00:00:00Z",
    run: "https://github.com/naruyaizumi/liora/actions/runs/1",
    compare: "https://github.com/naruyaizumi/liora/compare/before...abcdef1",
    commits: [{ id: "abcdef1", message: "Fix CI", author: "Octo Cat" }],
    files: [{ name: "apps/bot/src/main.ts", status: "modified", add: 2, del: 1 }],
    jobs: {
        eslint: { result: "success" },
        "dependency-audit": {
            result: "success",
            outputs: { findings: 2, detail: "high example" },
        },
    },
    timing: [{ name: "Code Quality", seconds: 2 }],
};

const releasePayload = {
    kind: "release",
    version: "1.2.3",
    repo,
    branch: "main",
    sha: "abcdef1",
    actor: "octocat",
    number: "43",
    time: "2026-01-01T00:00:00Z",
    jobs: { verify: { result: "success" } },
    release: {
        body: "First line\nSecond line",
        url: "https://github.com/naruyaizumi/liora/releases/v1.2.3",
    },
};

async function post(
    body,
    event,
    delivery,
    suppliedSignature = signature(body),
    contentType = "application/json"
) {
    const response = await fetch("http://127.0.0.1:3000/webhook/github", {
        method: "POST",
        headers: {
            connection: "close",
            "content-type": contentType,
            "x-github-event": event,
            "x-github-delivery": delivery,
            "x-hub-signature-256": suppliedSignature,
        },
        body,
    });
    const status = response.status;
    await response.text();
    return status;
}

async function waitForMessages(count) {
    for (let attempt = 0; attempt < 100; attempt++) {
        if (sent.length >= count) return;
        await sleep(20);
    }
    throw new Error(`Expected ${count} messages, received ${sent.length}`);
}

beforeAll(async () => {
    process.env.GITHUB_WEBHOOK_SECRET = secret;
    process.env.GITHUB_REPOSITORY = repo;
    server = startWebhook(() => socket);
    if (!server) throw new Error("Webhook did not start");
    if (!server.listening) {
        await new Promise((resolve) => server.once("listening", resolve));
    }
});

afterAll(async () => {
    if (server) {
        await new Promise((resolve) => {
            server.close(resolve);
            server.closeAllConnections?.();
        });
    }
    if (previousSecret === undefined) delete process.env.GITHUB_WEBHOOK_SECRET;
    else process.env.GITHUB_WEBHOOK_SECRET = previousSecret;
    if (previousRepo === undefined) delete process.env.GITHUB_REPOSITORY;
    else process.env.GITHUB_REPOSITORY = previousRepo;
});

describe("GitHub App webhook receiver", () => {
    it("validates and delivers CI and release notifications without duplicates", async () => {
        const ciBody = JSON.stringify(envelope(ciPayload));
        expect(await post(ciBody, "repository_dispatch", "delivery-ci")).toBe(202);
        await waitForMessages(3);

        expect(sent.slice(0, 3).map((item) => item.jid)).toEqual([
            "120363430944108991@g.us",
            "120363427190001576@g.us",
            "160409143267516@lid",
        ]);
        expect(sent[0].text).toContain("DEVELOPMENT UPDATE #42");
        expect(sent[0].text).toContain("Fix CI");
        expect(sent[0].text).toContain("apps/bot/src/main.ts");
        expect(sent[0].text).toContain("Code Quality");
        expect(sent[0].text).toContain("2 findings found");
        expect(sent[0].text).toContain("high example");

        expect(await post(ciBody, "repository_dispatch", "delivery-ci")).toBe(204);
        expect(
            await post(ciBody, "repository_dispatch", "delivery-bad-signature", "sha256=bad")
        ).toBe(401);
        expect(await post(JSON.stringify({ zen: "Keep it simple" }), "ping", "delivery-ping")).toBe(
            204
        );
        expect(
            await post(
                JSON.stringify(envelope(ciPayload, "another/repository")),
                "repository_dispatch",
                "delivery-other-repo"
            )
        ).toBe(204);
        await sleep(50);
        expect(sent).toHaveLength(3);

        const releaseBody = `payload=${encodeURIComponent(JSON.stringify(envelope(releasePayload)))}`;
        expect(
            await post(
                releaseBody,
                "repository_dispatch",
                "delivery-release",
                signature(releaseBody),
                "application/x-www-form-urlencoded; charset=utf-8"
            )
        ).toBe(202);
        await waitForMessages(6);
        expect(sent[3].text).toContain("LIORA | RELEASE v1.2.3");
        expect(sent[3].text).toContain("First line");
        expect(sent[3].text).toContain("Second line");
        expect(sent[3].text).toContain("https://github.com/naruyaizumi/liora/releases/v1.2.3");
    });
});
