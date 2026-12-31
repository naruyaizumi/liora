/**
 * @file Group metadata cache and name lookup
 * @module core/socket/groups
 * @description Bounded cache that backs Baileys' cachedGroupMetadata, fetched
 * lazily and evicted by size and age. Names come from the persistent store.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import type { GroupMetadata } from "baileys";
import type { LioraSocket, MessageStore } from "../../../types/index.ts";

const GROUP_TTL_MS = 60 * 60 * 1000;
const MAX_GROUPS = 100;

class LRUCache<K, V> {
    private max: number;
    private map = new Map<K, V>();

    constructor(max: number) {
        this.max = max;
    }

    get(key: K): V | undefined {
        if (!this.map.has(key)) return undefined;
        const value = this.map.get(key) as V;
        this.map.delete(key);
        this.map.set(key, value);
        return value;
    }

    set(key: K, value: V): void {
        this.map.delete(key);
        this.map.set(key, value);
        if (this.map.size > this.max) {
            const oldest = this.map.keys().next().value as K | undefined;
            if (oldest !== undefined) this.map.delete(oldest);
        }
    }

    delete(key: K): void {
        this.map.delete(key);
    }
}

interface CacheEntry {
    at: number;
    meta: GroupMetadata;
}

const compact = (meta: GroupMetadata): GroupMetadata => ({
    ...meta,
    participants: (meta.participants || []).map(({ id, lid, phoneNumber, admin }) => ({
        id,
        lid,
        phoneNumber,
        admin,
    })),
});

export default function bind(sock: LioraSocket, db: MessageStore): void {
    const groups = new LRUCache<string, CacheEntry>(MAX_GROUPS);
    const pending = new Map<string, Promise<GroupMetadata | null>>();
    const queued = new Set<string>();

    const fresh = (entry: CacheEntry | undefined): boolean =>
        !!entry && Date.now() - entry.at < GROUP_TTL_MS;

    const put = (meta: GroupMetadata): void => {
        if (meta?.id) groups.set(meta.id, { at: Date.now(), meta: compact(meta) });
    };

    const fetchGroup = (id: string): Promise<GroupMetadata | null> => {
        const existing = pending.get(id);
        if (existing) return existing;

        const task = sock
            .groupMetadata(id)
            .then((meta) => {
                if (!meta) return null;
                put({ ...meta, id });
                return groups.get(id)?.meta ?? null;
            })
            .catch((e: Error) => {
                global.logger?.debug({ id, error: e?.message }, "Group metadata fetch failed");
                return null;
            })
            .finally(() => pending.delete(id));

        pending.set(id, task);
        return task;
    };

    const refreshGroup = async (id: string): Promise<void> => {
        const inflight = pending.get(id);

        if (inflight) {
            if (!queued.has(id)) {
                queued.add(id);
                inflight.then(() => {
                    queued.delete(id);
                    return refreshGroup(id);
                });
            }
            return;
        }

        if (!(await fetchGroup(id))) groups.delete(id);
    };

    sock.peekGroup = (id: string) => {
        const entry = groups.get(id);
        return entry && fresh(entry) ? entry.meta : undefined;
    };

    sock.getGroup = async (id: string) => {
        const entry = groups.get(id);
        if (entry && fresh(entry)) return entry.meta;
        return (await fetchGroup(id)) || entry?.meta || null;
    };

    sock.getName = async (jid: string | null = "", withoutContact = false): Promise<string> => {
        const decoded = sock.decodeJid(jid);
        if (!decoded || withoutContact) return decoded || "";

        if (decoded.endsWith("@g.us")) return (await sock.getGroup(decoded))?.subject || decoded;

        const me = sock.user;
        if (me && (decoded === sock.decodeJid(me.id) || decoded === sock.decodeJid(me.lid || ""))) {
            return me.name || decoded;
        }

        return db.nameOf(decoded) || decoded;
    };

    sock.ev.on("groups.upsert", (list) => {
        for (const meta of list || []) put(meta);
    });

    sock.ev.on("groups.update", (updates) => {
        for (const update of updates || []) {
            const entry = update?.id ? groups.get(update.id) : undefined;
            if (entry) put({ ...entry.meta, ...update, participants: entry.meta.participants });
        }
    });

    sock.ev.on("group-participants.update", ({ id }) => {
        if (id && groups.get(id)) {
            refreshGroup(id).catch((e: Error) => {
                global.logger?.warn({ id, error: e?.message }, "Group refresh failed");
            });
        }
    });
}
