/**
 * @file Deletion, dedupe, settings, addon, label and cache tables
 * @module core/store/records
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { BufferJSON } from "baileys";
import type { DatabaseSync } from "node:sqlite";
import type { LabelRecord, StoreState, StateCache } from "../../../types/index.ts";

const DAY_SEC = 86_400;
const TOMBSTONE_DAYS = 30;
const PROCESSED_DAYS = 2;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS deleted (id TEXT PRIMARY KEY, ts INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS processed (
    chat TEXT NOT NULL,
    id TEXT NOT NULL,
    ts INTEGER NOT NULL,
    PRIMARY KEY (chat, id)
);
CREATE TABLE IF NOT EXISTS settings (
    scope TEXT NOT NULL,
    name TEXT NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY (scope, name)
);
CREATE TABLE IF NOT EXISTS addons (
    chat TEXT NOT NULL,
    id TEXT NOT NULL,
    kind TEXT NOT NULL,
    actor TEXT NOT NULL,
    value TEXT NOT NULL,
    ts INTEGER NOT NULL,
    PRIMARY KEY (chat, id, kind, actor)
);
CREATE INDEX IF NOT EXISTS addons_ts ON addons (ts);
CREATE TABLE IF NOT EXISTS labels (id TEXT PRIMARY KEY, name TEXT NOT NULL, color INTEGER);
CREATE TABLE IF NOT EXISTS label_links (
    label TEXT NOT NULL,
    chat TEXT NOT NULL,
    message TEXT NOT NULL,
    PRIMARY KEY (label, chat, message)
);
CREATE TABLE IF NOT EXISTS cache (
    ns TEXT NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    expires INTEGER NOT NULL,
    PRIMARY KEY (ns, key)
);
`;

const now = (): number => Math.floor(Date.now() / 1000);

interface LabelLinkRef {
    labelId: string;
    chatId: string;
    messageId?: string;
}

export function openState(db: DatabaseSync, isClosed: () => boolean): StoreState {
    db.exec(SCHEMA);

    const sql = {
        addDeleted: db.prepare("INSERT OR REPLACE INTO deleted (id, ts) VALUES (?, ?)"),
        isDeleted: db.prepare("SELECT 1 FROM deleted WHERE id = ?"),
        claim: db.prepare("INSERT OR IGNORE INTO processed (chat, id, ts) VALUES (?, ?, ?)"),
        getSetting: db.prepare("SELECT value FROM settings WHERE scope = ? AND name = ?"),
        putSetting: db.prepare(
            "INSERT OR REPLACE INTO settings (scope, name, value) VALUES (?, ?, ?)"
        ),
        delSetting: db.prepare("DELETE FROM settings WHERE scope = ? AND name = ?"),
        putAddon: db.prepare(`
            INSERT OR REPLACE INTO addons (chat, id, kind, actor, value, ts)
            VALUES (?, ?, ?, ?, ?, ?)`),
        delAddon: db.prepare(
            "DELETE FROM addons WHERE chat = ? AND id = ? AND kind = ? AND actor = ?"
        ),
        addonsOf: db.prepare("SELECT kind, actor, value, ts FROM addons WHERE chat = ? AND id = ?"),
        delAddons: db.prepare("DELETE FROM addons WHERE id = ?"),
        putLabel: db.prepare("INSERT OR REPLACE INTO labels (id, name, color) VALUES (?, ?, ?)"),
        delLabel: db.prepare("DELETE FROM labels WHERE id = ?"),
        delLabelLinks: db.prepare("DELETE FROM label_links WHERE label = ?"),
        listLabels: db.prepare("SELECT id, name, color FROM labels ORDER BY name"),
        link: db.prepare(
            "INSERT OR IGNORE INTO label_links (label, chat, message) VALUES (?, ?, ?)"
        ),
        unlink: db.prepare("DELETE FROM label_links WHERE label = ? AND chat = ? AND message = ?"),
        labelled: db.prepare("SELECT chat, message FROM label_links WHERE label = ?"),
        getCache: db.prepare("SELECT value, expires FROM cache WHERE ns = ? AND key = ?"),
        putCache: db.prepare(
            "INSERT OR REPLACE INTO cache (ns, key, value, expires) VALUES (?, ?, ?, ?)"
        ),
        delCache: db.prepare("DELETE FROM cache WHERE ns = ? AND key = ?"),
        flushCache: db.prepare("DELETE FROM cache WHERE ns = ?"),
        pruneDeleted: db.prepare("DELETE FROM deleted WHERE ts < ?"),
        pruneProcessed: db.prepare("DELETE FROM processed WHERE ts < ?"),
        pruneAddons: db.prepare("DELETE FROM addons WHERE ts < ?"),
        pruneCache: db.prepare("DELETE FROM cache WHERE expires < ?"),
    };

    const open = (): boolean => !isClosed();

    return {
        tombstone(id) {
            if (!open() || !id) return;
            sql.addDeleted.run(id, now());
            sql.delAddons.run(id);
        },

        isDeleted: (id) => open() && !!sql.isDeleted.get(id),

        claim: (chat, id) => !open() || sql.claim.run(chat, id, now()).changes === 1,

        getSetting: (scope, name) =>
            open()
                ? (sql.getSetting.get(scope, name) as { value?: string } | undefined)?.value
                : undefined,

        setSetting(scope, name, value) {
            if (!open()) return;
            if (value === null) sql.delSetting.run(scope, name);
            else sql.putSetting.run(scope, name, String(value));
        },

        putAddon(chat, id, kind, actor, value, ts) {
            if (!open() || !chat || !id || !actor) return;
            if (value === null) sql.delAddon.run(chat, id, kind, actor);
            else sql.putAddon.run(chat, id, kind, actor, String(value), ts || now());
        },

        addonsOf: (chat, id) => (open() ? sql.addonsOf.all(chat, id) : []),

        saveLabel(label: LabelRecord) {
            if (!open() || !label?.id) return;
            if (label.deleted) {
                sql.delLabel.run(label.id);
                sql.delLabelLinks.run(label.id);
            } else {
                sql.putLabel.run(label.id, label.name || label.id, label.color ?? null);
            }
        },

        linkLabel({ labelId, chatId, messageId = "" }: LabelLinkRef, add: boolean) {
            if (!open() || !labelId || !chatId) return;
            (add ? sql.link : sql.unlink).run(labelId, chatId, messageId);
        },

        labels: () => (open() ? (sql.listLabels.all() as unknown as LabelRecord[]) : []),

        labelled: (labelId) =>
            open() ? (sql.labelled.all(labelId) as { chat: string; message: string }[]) : [],

        cache(ns, ttlSec): StateCache {
            return {
                async get(key) {
                    if (!open()) return undefined;
                    const row = sql.getCache.get(ns, key) as
                        { value: string; expires: number } | undefined;
                    if (!row) return undefined;
                    if (row.expires < now()) {
                        sql.delCache.run(ns, key);
                        return undefined;
                    }
                    return JSON.parse(row.value, BufferJSON.reviver) as unknown;
                },
                async set(key, value) {
                    if (!open()) return;
                    const data = JSON.stringify(value, BufferJSON.replacer);
                    sql.putCache.run(ns, key, data, now() + ttlSec);
                },
                async del(key) {
                    if (open()) sql.delCache.run(ns, key);
                },
                async flushAll() {
                    if (open()) sql.flushCache.run(ns);
                },
            };
        },

        prune(retentionDays) {
            sql.pruneDeleted.run(now() - TOMBSTONE_DAYS * DAY_SEC);
            sql.pruneProcessed.run(now() - PROCESSED_DAYS * DAY_SEC);
            sql.pruneAddons.run(now() - retentionDays * DAY_SEC);
            sql.pruneCache.run(now());
        },
    };
}
