/**
 * @file Persistent message, contact and chat store on node:sqlite
 * @module core/store/db
 * @description Backs Baileys' getMessage, chat actions and name lookups across
 * restarts. Deleted messages are tombstoned so they can never be resent.
 * Kept apart from the auth database, bounded by age and rows.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { chmodSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
    isJidGroup,
    isJidNewsletter,
    isJidStatusBroadcast,
    isLidUser,
    isPnUser,
    jidNormalizedUser,
    proto,
} from "baileys";
import { openState } from "./state.js";

const DAY_SEC = 86_400;
const PRUNE_EVERY_MS = 6 * 60 * 60 * 1000;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS messages (
    chat TEXT NOT NULL,
    id TEXT NOT NULL,
    from_me INTEGER NOT NULL,
    alt TEXT,
    ts INTEGER NOT NULL,
    starred INTEGER NOT NULL DEFAULT 0,
    data BLOB NOT NULL,
    PRIMARY KEY (chat, id, from_me)
);
CREATE INDEX IF NOT EXISTS messages_id ON messages (id, from_me);
CREATE INDEX IF NOT EXISTS messages_ts ON messages (ts);
CREATE TABLE IF NOT EXISTS contacts (
    jid TEXT PRIMARY KEY,
    lid TEXT,
    pn TEXT,
    name TEXT,
    notify TEXT
);
CREATE INDEX IF NOT EXISTS contacts_lid ON contacts (lid);
CREATE INDEX IF NOT EXISTS contacts_pn ON contacts (pn);
CREATE TABLE IF NOT EXISTS chats (
    jid TEXT PRIMARY KEY,
    name TEXT,
    archived INTEGER,
    pinned INTEGER,
    mute_until INTEGER
);
`;

const COLUMNS = [
    ["messages", "participant", "TEXT"],
    ["contacts", "username", "TEXT"],
    ["chats", "unread", "INTEGER"],
    ["chats", "locked", "INTEGER"],
];

const norm = (jid) => (jid ? jidNormalizedUser(jid) || jid : null);

const num = (value) => {
    if (value === null || value === undefined) return null;
    const n = typeof value === "boolean" ? Number(value) : Number(value.toString());
    return Number.isFinite(n) ? n : null;
};

const actorOf = (key) =>
    key?.fromMe ? "me" : norm(key?.participant || key?.remoteJid) || undefined;

export function openStore(path, { retentionDays = 14, maxMessages = 100_000 } = {}) {
    const db = new DatabaseSync(path);
    if (path !== ":memory:") chmodSync(path, 0o600);

    db.exec("PRAGMA journal_mode = WAL");
    db.exec("PRAGMA synchronous = NORMAL");
    db.exec("PRAGMA busy_timeout = 5000");
    db.exec(SCHEMA);

    for (const [table, column, type] of COLUMNS) {
        const known = db.prepare(`PRAGMA table_info(${table})`).all();
        if (!known.some((c) => c.name === column)) {
            db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
        }
    }

    let closed = false;
    const state = openState(db, () => closed);
    const removalListeners = new Set();

    const sql = {
        putMessage: db.prepare(`
            INSERT INTO messages (chat, id, from_me, alt, ts, data, participant)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (chat, id, from_me) DO UPDATE SET
                data = excluded.data,
                alt = COALESCE(excluded.alt, alt),
                participant = COALESCE(excluded.participant, participant)`),
        recentMessages: db.prepare(`
            SELECT chat, id, from_me, participant, ts, data FROM messages
            WHERE chat = ? OR alt = ? ORDER BY ts DESC LIMIT ?`),
        findById: db.prepare(`
            SELECT chat, id, from_me, participant, ts, data FROM messages
            WHERE id = ? AND (chat = ? OR alt = ?) LIMIT 1`),
        findMessage: db.prepare(`
            SELECT chat, participant, data FROM messages
            WHERE id = ? AND from_me = ? AND (chat = ? OR alt = ?) LIMIT 1`),
        setData: db.prepare("UPDATE messages SET data = ? WHERE chat = ? AND id = ? AND from_me = ?"),
        setStarred: db.prepare(
            "UPDATE messages SET starred = ? WHERE id = ? AND from_me = ? AND (chat = ? OR alt = ?)"
        ),
        chatsOfId: db.prepare("SELECT chat, alt FROM messages WHERE id = ?"),
        deleteById: db.prepare("DELETE FROM messages WHERE id = ?"),
        chatIds: db.prepare("SELECT id FROM messages WHERE chat = ? OR alt = ?"),
        deleteChatMessages: db.prepare("DELETE FROM messages WHERE chat = ? OR alt = ?"),
        pruneAge: db.prepare("DELETE FROM messages WHERE ts < ? AND starred = 0"),
        pruneRows: db.prepare(
            "DELETE FROM messages WHERE rowid IN (SELECT rowid FROM messages ORDER BY ts DESC LIMIT -1 OFFSET ?)"
        ),
        putContact: db.prepare(`
            INSERT INTO contacts (jid, lid, pn, name, notify) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (jid) DO UPDATE SET
                lid = COALESCE(excluded.lid, lid),
                pn = COALESCE(excluded.pn, pn),
                name = COALESCE(excluded.name, name),
                notify = COALESCE(excluded.notify, notify)`),
        setUsername: db.prepare("UPDATE contacts SET username = ? WHERE jid = ? OR lid = ?"),
        findContact: db.prepare(`
            SELECT jid, lid, pn, name, notify, username FROM contacts
            WHERE jid = ? OR lid = ? OR pn = ?
            ORDER BY name IS NULL LIMIT 1`),
        statusJids: db.prepare(
            "SELECT DISTINCT COALESCE(pn, jid) AS jid FROM contacts WHERE name IS NOT NULL LIMIT ?"
        ),
        linkLid: db.prepare("UPDATE contacts SET lid = ? WHERE pn = ? AND lid IS NULL"),
        linkPn: db.prepare("UPDATE contacts SET pn = ? WHERE lid = ? AND pn IS NULL"),
        getChat: db.prepare("SELECT * FROM chats WHERE jid = ?"),
        putChat: db.prepare(`
            INSERT OR REPLACE INTO chats (jid, name, archived, pinned, mute_until, unread, locked)
            VALUES (?, ?, ?, ?, ?, ?, ?)`),
        deleteChat: db.prepare("DELETE FROM chats WHERE jid = ?"),
    };

    const transaction = (task) => {
        db.exec("BEGIN IMMEDIATE");
        try {
            task();
            db.exec("COMMIT");
        } catch (e) {
            try {
                db.exec("ROLLBACK");
            } catch (rollback) {
                global.logger?.warn({ error: rollback.message }, "Store rollback failed");
            }
            throw e;
        }
    };

    const find = (key, jid) => sql.findMessage.get(key.id, key.fromMe ? 1 : 0, jid, jid);

    const remove = (id, hints = []) => {
        if (!id) return;
        const chats = new Set(hints.map(norm).filter(Boolean));
        for (const row of sql.chatsOfId.all(id)) {
            chats.add(row.chat);
            if (row.alt) chats.add(row.alt);
        }
        state.tombstone(id);
        sql.deleteById.run(id);
        for (const listener of removalListeners) listener([...chats], id);
    };

    const removeChat = (jid) => {
        for (const { id } of sql.chatIds.all(jid, jid)) remove(id, [jid]);
    };

    const saveContact = (contact) => {
        const jid = norm(contact?.id);
        if (!jid) return;

        const lid = norm(contact.lid) ?? (isLidUser(jid) ? jid : null);
        const pn = norm(contact.phoneNumber) ?? (isPnUser(jid) ? jid : null);
        sql.putContact.run(jid, lid, pn, contact.name || null, contact.notify || null);

        if (Object.hasOwn(contact, "username")) {
            sql.setUsername.run(contact.username || null, jid, jid);
        }
    };

    const saveMessage = (msg) => {
        const key = msg?.key;
        const chat = norm(key?.remoteJid);
        if (!chat || !key.id) return;

        if (msg.pushName && !key.fromMe) {
            const id = norm(key.participant || key.remoteJid);
            const alt = norm(key.participant ? key.participantAlt : key.remoteJidAlt);
            if (isPnUser(id) || isLidUser(id)) {
                saveContact({
                    id,
                    lid: isLidUser(alt) ? alt : undefined,
                    phoneNumber: isPnUser(alt) ? alt : undefined,
                    notify: msg.pushName,
                });
            }
        }

        if (!msg.message || isJidNewsletter(chat)) return;
        if (isJidStatusBroadcast(chat) && !key.fromMe) return;
        if (state.isDeleted(key.id)) return;

        try {
            sql.putMessage.run(
                chat,
                key.id,
                key.fromMe ? 1 : 0,
                norm(key.remoteJidAlt),
                num(msg.messageTimestamp) || Math.floor(Date.now() / 1000),
                proto.Message.encode(msg.message).finish(),
                norm(key.participant)
            );
        } catch (e) {
            global.logger?.warn({ id: key.id, error: e.message }, "Message not stored");
        }
    };

    const sameAuthor = (row, key) =>
        !row.participant ||
        !key.participant ||
        [key.participant, key.participantAlt].map(norm).includes(row.participant);

    const applyEdit = (key, jid, edited) => {
        const row = find(key, jid);
        if (!row || !sameAuthor(row, key)) return;

        const { messageContextInfo } = proto.Message.decode(row.data);
        const data = proto.Message.encode({ ...edited, messageContextInfo }).finish();
        sql.setData.run(data, row.chat, key.id, key.fromMe ? 1 : 0);
    };

    const updateMessage = ({ key, update }) => {
        const jid = norm(key?.remoteJid);
        if (!jid || !key.id) return;

        if (update.message === null) {
            remove(key.id, [jid, key.remoteJidAlt]);
            return;
        }

        if (update.starred !== undefined && update.starred !== null) {
            sql.setStarred.run(update.starred ? 1 : 0, key.id, key.fromMe ? 1 : 0, jid, jid);
        }

        const edited = update.message?.editedMessage?.message;
        if (edited) applyEdit(key, jid, edited);

        if (update.status >= proto.WebMessageInfo.Status.DELIVERY_ACK && !isJidGroup(jid)) {
            state.putAddon(jid, key.id, "status", jid, update.status);
        }

        for (const vote of update.pollUpdates || []) {
            const options = (vote.vote?.selectedOptions || []).map((o) =>
                Buffer.from(o).toString("base64")
            );
            state.putAddon(
                jid,
                key.id,
                "vote",
                actorOf(vote.pollUpdateMessageKey),
                JSON.stringify(options),
                num(vote.senderTimestampMs) ? Math.floor(num(vote.senderTimestampMs) / 1000) : null
            );
        }

        for (const entry of update.eventResponses || []) {
            state.putAddon(
                jid,
                key.id,
                "rsvp",
                actorOf(entry.eventResponseMessageKey),
                entry.response?.response ?? 0
            );
        }
    };

    const saveChat = (chat) => {
        const jid = norm(chat?.id);
        if (!jid) return;

        const prev = sql.getChat.get(jid) ?? {};
        const pick = (field, column) =>
            Object.hasOwn(chat, field) ? num(chat[field]) : (prev[column] ?? null);

        sql.putChat.run(
            jid,
            chat.name || prev.name || null,
            pick("archived", "archived"),
            pick("pinned", "pinned"),
            pick("muteEndTime", "mute_until"),
            pick("unreadCount", "unread"),
            pick("locked", "locked")
        );
    };

    const link = (lid, pn) => {
        if (!lid || !pn) return;
        sql.linkLid.run(norm(lid), norm(pn));
        sql.linkPn.run(norm(pn), norm(lid));
    };

    const each = (list, task) => {
        for (const item of list || []) task(item);
    };

    const handlers = {
        "messages.upsert": ({ messages }) => each(messages, saveMessage),
        "messages.update": (updates) => each(updates, updateMessage),
        "messages.delete": (event) => {
            if (event.all) return removeChat(norm(event.jid));
            each(event.keys, (key) => remove(key.id, [key.remoteJid, key.remoteJidAlt]));
        },
        "messages.reaction": (list) =>
            each(list, ({ key, reaction }) => {
                const chat = norm(key?.remoteJid);
                state.putAddon(chat, key?.id, "reaction", actorOf(reaction?.key), reaction?.text || null);
            }),
        "message-receipt.update": (list) =>
            each(list, ({ key, receipt }) => {
                const chat = norm(key?.remoteJid);
                const who = norm(receipt?.userJid);
                const kinds = [
                    ["delivered", receipt?.receiptTimestamp],
                    ["read", receipt?.readTimestamp],
                    ["played", receipt?.playedTimestamp],
                ];
                for (const [kind, ts] of kinds) {
                    if (ts) state.putAddon(chat, key?.id, kind, who, 1, num(ts));
                }
            }),
        "messaging-history.set": ({ chats, contacts, messages, lidPnMappings }) => {
            each(chats, saveChat);
            each(contacts, saveContact);
            each(lidPnMappings, ({ lid, pn }) => link(lid, pn));
            each(messages, saveMessage);
        },
        "chats.upsert": (list) => each(list, saveChat),
        "chats.update": (list) => each(list, saveChat),
        "chats.lock": ({ id, locked }) => saveChat({ id, locked }),
        "chats.delete": (ids) =>
            each(ids, (id) => {
                const jid = norm(id);
                removeChat(jid);
                sql.deleteChat.run(jid);
            }),
        "contacts.upsert": (list) => each(list, saveContact),
        "contacts.update": (list) => each(list, saveContact),
        "lid-mapping.update": (event) => each([event].flat(), ({ lid, pn }) => link(lid, pn)),
        "labels.edit": (label) => state.saveLabel(label),
        "labels.association": ({ association, type }) =>
            state.linkLabel(association, type === "add"),
    };

    const prune = () => {
        transaction(() => {
            sql.pruneAge.run(Math.floor(Date.now() / 1000) - retentionDays * DAY_SEC);
            sql.pruneRows.run(maxMessages);
            state.prune(retentionDays);
        });
    };

    prune();

    const timer = setInterval(() => {
        try {
            prune();
        } catch (e) {
            global.logger?.error({ error: e.message }, "Store prune failed");
        }
    }, PRUNE_EVERY_MS);
    timer.unref();

    const toMessage = (row) => ({
        key: {
            remoteJid: row.chat,
            id: row.id,
            fromMe: !!row.from_me,
            ...(row.participant ? { participant: row.participant } : {}),
        },
        messageTimestamp: row.ts,
        message: proto.Message.decode(row.data),
    });

    return {
        state,

        bind(ev) {
            for (const [event, handle] of Object.entries(handlers)) {
                ev.on(event, (payload) => {
                    if (closed) return;
                    try {
                        transaction(() => handle(payload));
                    } catch (e) {
                        global.logger?.error({ event, error: e.message }, "Store write failed");
                    }
                });
            }
        },

        onRemoved(listener) {
            removalListeners.add(listener);
        },

        async getMessage(key, lidMapping) {
            if (closed || !key?.id || !key.remoteJid) return undefined;

            try {
                if (state.isDeleted(key.id)) return undefined;

                const jid = norm(key.remoteJid);
                let row = find(key, jid);

                if (!row && lidMapping) {
                    const other = isLidUser(jid)
                        ? await lidMapping.getPNForLID(jid)
                        : isPnUser(jid)
                          ? await lidMapping.getLIDForPN(jid)
                          : null;
                    if (other && !closed) row = find(key, norm(other));
                }

                return row ? proto.Message.decode(row.data) : undefined;
            } catch (e) {
                global.logger?.error({ id: key.id, error: e.message }, "Store read failed");
                return undefined;
            }
        },

        find(chat, id) {
            if (closed || !id) return undefined;
            const jid = norm(chat);
            const row = sql.findById.get(id, jid, jid);
            return row && toMessage(row);
        },

        contact(jid) {
            if (closed || !jid) return undefined;
            return sql.findContact.get(jid, jid, jid);
        },

        nameOf(jid) {
            const row = this.contact(jid);
            return row?.name || row?.notify || (row?.username ? `@${row.username}` : undefined);
        },

        statusJids(limit = 1000) {
            return closed ? [] : sql.statusJids.all(limit).map((row) => row.jid);
        },

        chat(jid) {
            return closed ? undefined : sql.getChat.get(norm(jid));
        },

        recent(chat, limit = 100) {
            if (closed) return [];
            const jid = norm(chat);
            return sql.recentMessages.all(jid, jid, limit).map(toMessage);
        },

        lastMessages(chat) {
            const usable = this.recent(chat, 20).find(
                ({ key }) => key.fromMe || !isJidGroup(key.remoteJid) || key.participant
            );
            return usable ? [usable] : [];
        },

        remember(chat, id, message) {
            if (closed || !id) return;
            try {
                transaction(() =>
                    saveMessage({ key: { remoteJid: chat, id, fromMe: true }, message })
                );
            } catch (e) {
                global.logger?.error({ id, error: e.message }, "Store write failed");
            }
        },

        prune,

        close() {
            if (closed) return;
            closed = true;
            clearInterval(timer);
            db.close();
        },
    };
}
