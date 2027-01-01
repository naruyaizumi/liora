import { isGithubSnapshot } from "../../apps/website/src/lib/github/normalize.js";
import type { GithubSnapshot } from "../../apps/website/src/lib/github/types.js";

const snapshotKey = "github:snapshot:v1";
const deliveryPrefix = "github:delivery:";
const errorKey = "github:last-refresh-error";

export async function readSnapshotCache(env: Env): Promise<GithubSnapshot | null> {
    if (!env.GITHUB_CACHE) return null;
    try {
        const raw = await env.GITHUB_CACHE.get(snapshotKey);
        if (!raw) return null;
        const value: unknown = JSON.parse(raw);
        return isGithubSnapshot(value) ? value : null;
    } catch {
        return null;
    }
}

export async function writeSnapshotCache(env: Env, snapshot: GithubSnapshot): Promise<boolean> {
    if (!env.GITHUB_CACHE) return false;
    try {
        await env.GITHUB_CACHE.put(snapshotKey, JSON.stringify(snapshot), {
            expirationTtl: 2_592_000,
        });
        return true;
    } catch {
        return false;
    }
}

export function isFreshSnapshot(
    snapshot: GithubSnapshot,
    now = Date.now(),
    maxAgeMs = 300_000
): boolean {
    if (!snapshot.synchronizedAt) return false;
    const synchronized = Date.parse(snapshot.synchronizedAt);
    if (Number.isNaN(synchronized)) return false;
    const age = now - synchronized;
    return age >= -60_000 && age <= maxAgeMs;
}

export async function hasDelivery(env: Env, delivery: string): Promise<boolean> {
    if (!env.GITHUB_CACHE) return false;
    try {
        return Boolean(await env.GITHUB_CACHE.get(`${deliveryPrefix}${delivery}`));
    } catch {
        return false;
    }
}

export async function recordDelivery(env: Env, delivery: string, event: string): Promise<boolean> {
    if (!env.GITHUB_CACHE) return false;
    try {
        await env.GITHUB_CACHE.put(
            `${deliveryPrefix}${delivery}`,
            JSON.stringify({ delivery, event, receivedAt: new Date().toISOString() }),
            { expirationTtl: 604_800 }
        );
        return true;
    } catch {
        return false;
    }
}

export async function recordRefreshError(env: Env, message: string | null): Promise<void> {
    if (!env.GITHUB_CACHE) return;
    try {
        if (message === null) await env.GITHUB_CACHE.delete(errorKey);
        else
            await env.GITHUB_CACHE.put(
                errorKey,
                JSON.stringify({
                    message: message.slice(0, 300),
                    recordedAt: new Date().toISOString(),
                }),
                { expirationTtl: 86_400 }
            );
    } catch {
        return;
    }
}
