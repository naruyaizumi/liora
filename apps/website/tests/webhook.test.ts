import { describe, expect, it } from "bun:test";
import { createWebhookHandler } from "../../../functions/api/github/webhook.js";
import { createActivityHandler } from "../../../functions/api/github/activity.js";
import { writeSnapshotCache } from "../../../functions/_lib/cache.js";
import { verifyGithubSignature } from "../../../functions/_lib/signature.js";
import { emptySnapshot } from "../src/lib/github/normalize.js";

const secret = "0123456789abcdef0123456789abcdef";

class MemoryKV {
    readonly values = new Map<string, string>();

    async get(key: string): Promise<string | null> {
        return this.values.get(key) ?? null;
    }

    async put(key: string, value: string): Promise<void> {
        this.values.set(key, value);
    }

    async delete(key: string): Promise<void> {
        this.values.delete(key);
    }
}

function arrayBuffer(bytes: Uint8Array): ArrayBuffer {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return copy.buffer;
}

async function sign(body: Uint8Array): Promise<string> {
    const key = await crypto.subtle.importKey(
        "raw",
        arrayBuffer(new TextEncoder().encode(secret)),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"]
    );
    const signature = await crypto.subtle.sign("HMAC", key, arrayBuffer(body));
    const hex = [...new Uint8Array(signature)]
        .map((value) => value.toString(16).padStart(2, "0"))
        .join("");
    return `sha256=${hex}`;
}

function snapshot() {
    return emptySnapshot({
        generatedAt: new Date().toISOString(),
        synchronizedAt: new Date().toISOString(),
        source: "static-build",
        syncMode: "on-request",
        stale: false,
        freshness: "fresh",
    });
}

function environment(kv: MemoryKV, assetResponse?: Response) {
    return {
        GITHUB_CACHE: kv,
        GITHUB_WEBHOOK_SECRET: secret,
        ASSETS: { fetch: async () => assetResponse ?? Response.json(snapshot()) },
    };
}

function context(request: Request, env: unknown, waits: Promise<unknown>[] = []) {
    return {
        request,
        env,
        waitUntil: (promise: Promise<unknown>) => {
            waits.push(promise);
        },
    } as never;
}

async function webhookRequest(
    payload: unknown,
    delivery = "delivery-0001",
    event = "push"
): Promise<Request> {
    const body = JSON.stringify(payload);
    const signature = await sign(new TextEncoder().encode(body));
    return new Request("https://liora.test/api/github/webhook", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-GitHub-Event": event,
            "X-GitHub-Delivery": delivery,
            "X-Hub-Signature-256": signature,
        },
        body,
    });
}

describe("GitHub webhook verification", () => {
    it("verifies HMAC signatures and rejects invalid input", async () => {
        const body = new TextEncoder().encode('{"ok":true}');
        const signature = await sign(body);
        expect(await verifyGithubSignature(body, secret, signature)).toBe(true);
        expect(await verifyGithubSignature(body, secret, `sha256=${"0".repeat(64)}`)).toBe(false);
        expect(await verifyGithubSignature(body, secret, "invalid")).toBe(false);
        expect(await verifyGithubSignature(body, "short", signature)).toBe(false);
    });

    it("accepts a signed event once and suppresses its replay", async () => {
        const kv = new MemoryKV();
        const waits: Promise<unknown>[] = [];
        let refreshes = 0;
        const handler = createWebhookHandler(async () => {
            refreshes += 1;
            return snapshot();
        });
        const payload = { repository: { full_name: "naruyaizumi/liora" } };
        const first = await handler(context(await webhookRequest(payload), environment(kv), waits));
        expect(first.status).toBe(202);
        expect(await first.json()).toMatchObject({
            status: "accepted",
            synchronized: false,
            event: "push",
        });
        await Promise.all(waits);
        expect(refreshes).toBe(1);

        const second = await handler(context(await webhookRequest(payload), environment(kv), []));
        expect(second.status).toBe(200);
        expect(await second.json()).toMatchObject({ status: "duplicate" });
        expect(refreshes).toBe(1);
    });

    it("rejects an invalid signature before refresh", async () => {
        const kv = new MemoryKV();
        let refreshes = 0;
        const handler = createWebhookHandler(async () => {
            refreshes += 1;
            return snapshot();
        });
        const request = await webhookRequest({ repository: { full_name: "naruyaizumi/liora" } });
        request.headers.set("X-Hub-Signature-256", `sha256=${"0".repeat(64)}`);
        const response = await handler(context(request, environment(kv), []));
        expect(response.status).toBe(401);
        expect(refreshes).toBe(0);
    });

    it("rejects a validly signed payload for another repository", async () => {
        const handler = createWebhookHandler(async () => snapshot());
        const response = await handler(
            context(
                await webhookRequest({ repository: { full_name: "example/other" } }),
                environment(new MemoryKV()),
                []
            )
        );
        expect(response.status).toBe(400);
        expect(await response.json()).toMatchObject({ error: "Repository mismatch" });
    });

    it("rejects unsupported events and oversized bodies", async () => {
        const handler = createWebhookHandler(async () => snapshot());
        const eventResponse = await handler(
            context(
                await webhookRequest(
                    { repository: { full_name: "naruyaizumi/liora" } },
                    "delivery-0002",
                    "star"
                ),
                environment(new MemoryKV()),
                []
            )
        );
        expect(eventResponse.status).toBe(400);

        const large = new Request("https://liora.test/api/github/webhook", {
            method: "POST",
            headers: { "Content-Type": "application/json", "Content-Length": "1000001" },
            body: "{}",
        });
        const largeResponse = await handler(context(large, environment(new MemoryKV()), []));
        expect(largeResponse.status).toBe(413);
    });
});

describe("GitHub activity function", () => {
    it("serves a fresh KV cache without refreshing", async () => {
        const kv = new MemoryKV();
        const env = environment(kv);
        await writeSnapshotCache(env as never, snapshot());
        let refreshes = 0;
        const handler = createActivityHandler(async () => {
            refreshes += 1;
            return snapshot();
        });
        const response = await handler(
            context(new Request("https://liora.test/api/github/activity.json"), env)
        );
        expect(response.status).toBe(200);
        expect(response.headers.get("x-liora-cache")).toBe("hit");
        expect(refreshes).toBe(0);
        expect(await response.json()).toMatchObject({ source: "kv-cache", stale: false });
    });

    it("returns stale cached data when refresh fails", async () => {
        const kv = new MemoryKV();
        const env = environment(kv);
        const stale = { ...snapshot(), synchronizedAt: "2020-01-01T00:00:00.000Z" };
        await writeSnapshotCache(env as never, stale);
        const handler = createActivityHandler(async () => {
            throw new Error("offline");
        });
        const response = await handler(
            context(new Request("https://liora.test/api/github/activity.json?refresh=1"), env)
        );
        expect(response.status).toBe(200);
        expect(response.headers.get("x-liora-cache")).toBe("stale");
        expect(await response.json()).toMatchObject({ source: "stale-cache", stale: true });
    });

    it("falls back to the static asset when no cached data exists", async () => {
        const kv = new MemoryKV();
        const env = environment(kv, Response.json(snapshot()));
        const handler = createActivityHandler(async () => {
            throw new Error("offline");
        });
        const response = await handler(
            context(new Request("https://liora.test/api/github/activity.json"), env)
        );
        expect(response.status).toBe(200);
        expect(response.headers.get("x-liora-cache")).toBe("static-fallback");
        expect(await response.json()).toMatchObject({ source: "static-build" });
    });

    it("rejects unsupported methods", async () => {
        const handler = createActivityHandler(async () => snapshot());
        const response = await handler(
            context(
                new Request("https://liora.test/api/github/activity.json", { method: "POST" }),
                environment(new MemoryKV())
            )
        );
        expect(response.status).toBe(405);
        expect(response.headers.get("allow")).toBe("GET");
    });
});
