import { hasDelivery, recordDelivery } from "../../_lib/cache.js";
import { jsonResponse, methodNotAllowed, readLimitedBody } from "../../_lib/http.js";
import { refreshGithubCache } from "../../_lib/refresh.js";
import { verifyGithubSignature } from "../../_lib/signature.js";
import type { GithubSnapshot } from "../../../apps/website/src/lib/github/types.js";

const allowedEvents = new Set([
    "push",
    "pull_request",
    "issues",
    "release",
    "create",
    "delete",
    "workflow_run",
    "milestone",
    "label",
    "repository",
]);

export function createWebhookHandler(
    refresh: (env: Env) => Promise<GithubSnapshot> = refreshGithubCache
): PagesFunction<Env> {
    return async (context) => {
        if (context.request.method !== "POST") return methodNotAllowed("POST");
        const secret = context.env.GITHUB_WEBHOOK_SECRET;
        if (!secret || secret.length < 16 || !context.env.GITHUB_CACHE) {
            return jsonResponse({ error: "Webhook synchronization is not configured" }, 503);
        }
        if (
            !context.request.headers.get("content-type")?.toLowerCase().includes("application/json")
        ) {
            return jsonResponse({ error: "Expected application/json" }, 415);
        }

        let body: Uint8Array;
        try {
            body = await readLimitedBody(context.request, 1_000_000);
        } catch {
            return jsonResponse({ error: "Request body is too large" }, 413);
        }
        const verified = await verifyGithubSignature(
            body,
            secret,
            context.request.headers.get("x-hub-signature-256")
        );
        if (!verified) return jsonResponse({ error: "Invalid webhook signature" }, 401);

        const event = context.request.headers.get("x-github-event") ?? "";
        const delivery = context.request.headers.get("x-github-delivery") ?? "";
        if (!allowedEvents.has(event) || !/^[a-z0-9-]{8,100}$/i.test(delivery)) {
            return jsonResponse({ error: "Unsupported event or delivery identifier" }, 400);
        }
        if (await hasDelivery(context.env, delivery))
            return jsonResponse({ status: "duplicate", delivery });

        let payload: unknown;
        try {
            payload = JSON.parse(new TextDecoder().decode(body));
        } catch {
            return jsonResponse({ error: "Invalid JSON payload" }, 400);
        }
        const repository =
            payload && typeof payload === "object"
                ? (payload as Record<string, unknown>).repository
                : null;
        const fullName =
            repository && typeof repository === "object"
                ? (repository as Record<string, unknown>).full_name
                : null;
        if (fullName !== "naruyaizumi/liora")
            return jsonResponse({ error: "Repository mismatch" }, 400);
        if (!(await recordDelivery(context.env, delivery, event))) {
            return jsonResponse({ error: "Delivery storage is unavailable" }, 503);
        }

        context.waitUntil(
            refresh(context.env)
                .then(() => undefined)
                .catch(() => undefined)
        );
        return jsonResponse({ status: "accepted", synchronized: false, event, delivery }, 202);
    };
}

export const onRequest = createWebhookHandler();
