/**
 * @file Lightweight group and name cache for Liora bot
 * @module core/store/store
 * @description Bounded caches that back Baileys' cachedGroupMetadata and
 * name lookups. Entries are fetched lazily and evicted by size and age.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

const GROUP_TTL_MS = 60 * 60 * 1000;
const MAX_GROUPS = 100;
const MAX_NAMES = 2000;

class LRU {
    constructor(max) {
        this.max = max;
        this.map = new Map();
    }

    get(key) {
        if (!this.map.has(key)) return undefined;
        const value = this.map.get(key);
        this.map.delete(key);
        this.map.set(key, value);
        return value;
    }

    set(key, value) {
        this.map.delete(key);
        this.map.set(key, value);
        if (this.map.size > this.max) this.map.delete(this.map.keys().next().value);
    }

    delete(key) {
        this.map.delete(key);
    }
}

const compact = (meta) => ({
    ...meta,
    participants: (meta.participants || []).map(({ id, lid, phoneNumber, admin }) => ({
        id,
        lid,
        phoneNumber,
        admin,
    })),
});

export default function bind(sock) {
    const groups = new LRU(MAX_GROUPS);
    const names = new LRU(MAX_NAMES);
    const pending = new Map();
    const queued = new Set();

    const fresh = (entry) => entry && Date.now() - entry.at < GROUP_TTL_MS;

    const put = (meta) => {
        if (meta?.id) groups.set(meta.id, { at: Date.now(), meta: compact(meta) });
    };

    const fetchGroup = (id) => {
        if (pending.has(id)) return pending.get(id);

        const task = sock
            .groupMetadata(id)
            .then((meta) => {
                if (!meta) return null;
                put({ ...meta, id });
                return groups.get(id).meta;
            })
            .catch(() => null)
            .finally(() => pending.delete(id));

        pending.set(id, task);
        return task;
    };

    const refreshGroup = async (id) => {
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

    const remember = (contact) => {
        const name = contact?.name || contact?.notify;
        if (!name) return;
        for (const id of [contact.id, contact.lid, contact.phoneNumber]) {
            if (id) names.set(id, name);
        }
    };

    sock.peekGroup = (id) => {
        const entry = groups.get(id);
        return fresh(entry) ? entry.meta : undefined;
    };

    sock.getGroup = async (id) => {
        const entry = groups.get(id);
        if (fresh(entry)) return entry.meta;
        return (await fetchGroup(id)) || entry?.meta || null;
    };

    sock.getName = async (jid = "", withoutContact = false) => {
        jid = sock.decodeJid(jid);
        if (!jid || withoutContact) return jid || "";

        if (jid.endsWith("@g.us")) return (await sock.getGroup(jid))?.subject || jid;

        const me = sock.user;
        if (me && (jid === sock.decodeJid(me.id) || jid === sock.decodeJid(me.lid))) {
            return me.name || jid;
        }

        return names.get(jid) || jid;
    };

    sock.ev.on("groups.upsert", (list) => {
        for (const meta of list || []) put(meta);
    });

    sock.ev.on("groups.update", (updates) => {
        for (const update of updates || []) {
            const entry = update?.id && groups.get(update.id);
            if (entry) put({ ...entry.meta, ...update, participants: entry.meta.participants });
        }
    });

    sock.ev.on("group-participants.update", ({ id }) => {
        if (id && groups.get(id)) refreshGroup(id);
    });

    sock.ev.on("contacts.upsert", (list) => {
        for (const contact of list || []) remember(contact);
    });

    sock.ev.on("contacts.update", (list) => {
        for (const contact of list || []) remember(contact);
    });

    sock.ev.on("messages.upsert", ({ messages }) => {
        for (const m of messages || []) {
            if (m.pushName && !m.key?.fromMe) {
                const id = sock.decodeJid(m.key?.participant || m.key?.remoteJid);
                if (id) names.set(id, m.pushName);
            }
        }
    });
}
