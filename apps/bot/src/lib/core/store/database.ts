/**
 * @file Persistent message, contact and chat store
 * @module core/store/database
 * @description Backs Baileys' getMessage, chat actions and name lookups across
 * restarts. Deleted messages are tombstoned so they can never be resent.
 * Kept apart from the auth database, bounded by age and rows.
 * @license Apache-2.0
 * @author Naruya Izumi
 */

import { chmodSync } from "node:fs";
import { Database } from "bun:sqlite";
import {
    isJidGroup,
    isJidNewsletter,
    isJidStatusBroadcast,
    isLidUser,
    isPnUser,
    jidNormalizedUser,
    proto,
} from "baileys";
import type { WAMessage, WAMessageKey } from "baileys";
import { openState } from "./records.ts";
import type {
    ChatRow,
    ContactRow,
    MessageRow,
    MessageStore,
    StoreState,
} from "../../../types/index.ts";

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

const COLUMNS: [string, string, string][] = [
    ["messages", "participant", "TEXT"],
    ["contacts", "username", "TEXT"],
    ["chats", "unread", "INTEGER"],
    ["chats", "locked", "INTEGER"],
];

const norm = (jid: string | null | undefined): string | null =>
    jid ? jidNormalizedUser(jid) || jid : null;

const num = (value: unknown): number | null => {
    if (value === null || value === undefined) return null;
    const n = typeof value === "boolean" ? Number(value) : Number(String(value));
    return Number.isFinite(n) ? n : null;
};

type MessageKeyLike = WAMessageKey;

const actorOf = (key: MessageKeyLike | null | undefined): string | null =>
    key?.fromMe ? "me" : norm(key?.participant || key?.remoteJid);

interface ContactInput {
    id?: string;
    lid?: string;
    phoneNumber?: string;
    name?: string | null;
    notify?: string | null;
    username?: string;
}

interface ChatInput {
    id?: string;
    name?: string | null;
    archived?: unknown;
    pinned?: unknown;
    muteEndTime?: unknown;
    unreadCount?: unknown;
    locked?: unknown;
}

interface LidPnMapping {
    lid: string;
    pn: string;
}

export function openStore(
    path: string,
    {
        retentionDays = 14,
        maxMessages = 100_000,
    }: { retentionDays?: number; maxMessages?: number } = {}
): MessageStore {
    const db = new Database(path);
    if (path !== ":memory:") chmodSync(path, 0o600);

    db.exec("PRAGMA journal_mode = WAL");
    db.exec("PRAGMA synchronous = NORMAL");
    db.exec("PRAGMA busy_timeout = 5000");
    db.exec(SCHEMA);

    for (const [table, column, type] of COLUMNS) {
        const known = db.query(`PRAGMA table_info(${table})`).all() as { name: string }[];
        if (!known.some((c) => c.name === column)) {
            db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
        }
    }

    let closed = false;
    const state: StoreState = openState(db, () => closed);
    const removalListeners = new Set<(chats: string[], id: string) => void>();

    const sql = {
        putMessage: db.query(`
            INSERT INTO messages (chat, id, from_me, alt, ts, data, participant)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (chat, id, from_me) DO UPDATE SET
                data = excluded.data,
                alt = COALESCE(excluded.alt, alt),
                participant = COALESCE(excluded.participant, participant)`),
        recentMessages: db.query(`
            SELECT chat, id, from_me, participant, ts, data FROM messages
            WHERE chat = ? OR alt = ? ORDER BY ts DESC LIMIT ?`),
        findById: db.query(`
            SELECT chat, id, from_me, participant, ts, data FROM messages
            WHERE id = ? AND (chat = ? OR alt = ?) LIMIT 1`),
        findMessage: db.query(`
            SELECT chat, participant, data FROM messages
            WHERE id = ? AND from_me = ? AND (chat = ? OR alt = ?) LIMIT 1`),
        setData: db.query("UPDATE messages SET data = ? WHERE chat = ? AND id = ? AND from_me = ?"),
        setStarred: db.query(
            "UPDATE messages SET starred = ? WHERE id = ? AND from_me = ? AND (chat = ? OR alt = ?)"
        ),
        chatsOfId: db.query("SELECT chat, alt FROM messages WHERE id = ?"),
        deleteById: db.query("DELETE FROM messages WHERE id = ?"),
        chatIds: db.query("SELECT id FROM messages WHERE chat = ? OR alt = ?"),
        deleteChatMessages: db.query("DELETE FROM messages WHERE chat = ? OR alt = ?"),
        pruneAge: db.query("DELETE FROM messages WHERE ts < ? AND starred = 0"),
        pruneRows: db.query(
            "DELETE FROM messages WHERE rowid IN (SELECT rowid FROM messages ORDER BY ts DESC LIMIT -1 OFFSET ?)"
        ),
        putContact: db.query(`
            INSERT INTO contacts (jid, lid, pn, name, notify) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (jid) DO UPDATE SET
                lid = COALESCE(excluded.lid, lid),
                pn = COALESCE(excluded.pn, pn),
                name = COALESCE(excluded.name, name),
                notify = COALESCE(excluded.notify, notify)`),
        setUsername: db.query("UPDATE contacts SET username = ? WHERE jid = ? OR lid = ?"),
        findContact: db.query(`
            SELECT jid, lid, pn, name, notify, username FROM contacts
            WHERE jid = ? OR lid = ? OR pn = ?
            ORDER BY name IS NULL LIMIT 1`),
        statusJids: db.query(
            "SELECT DISTINCT COALESCE(pn, jid) AS jid FROM contacts WHERE name IS NOT NULL LIMIT ?"
        ),
        linkLid: db.query("UPDATE contacts SET lid = ? WHERE pn = ? AND lid IS NULL"),
        linkPn: db.query("UPDATE contacts SET pn = ? WHERE lid = ? AND pn IS NULL"),
        getChat: db.query("SELECT * FROM chats WHERE jid = ?"),
        putChat: db.query(`
            INSERT OR REPLACE INTO chats (jid, name, archived, pinned, mute_until, unread, locked)
            VALUES (?, ?, ?, ?, ?, ?, ?)`),
        deleteChat: db.query("DELETE FROM chats WHERE jid = ?"),
    };

    const transaction = (task: () => void): void => {
        db.exec("BEGIN IMMEDIATE");
        try {
            task();
            db.exec("COMMIT");
        } catch (e) {
            try {
                db.exec("ROLLBACK");
            } catch (rollback) {
                global.logger?.warn(
                    { error: (rollback as Error).message },
                    "Store rollback failed"
                );
            }
            throw e;
        }
    };

    const find = (key: MessageKeyLike, jid: string): MessageRow | undefined =>
        (sql.findMessage.get(
            key.id as string,
            key.fromMe ? 1 : 0,
            jid,
            jid
        ) as MessageRow | null) ?? undefined;

    const remove = (
        id: string | null | undefined,
        hints: (string | null | undefined)[] = []
    ): void => {
        if (!id) return;
        const chats = new Set<string>();
        for (const h of hints) {
            const n = norm(h);
            if (n) chats.add(n);
        }
        for (const row of sql.chatsOfId.all(id) as { chat: string; alt?: string | null }[]) {
            chats.add(row.chat);
            if (row.alt) chats.add(row.alt);
        }
        state.tombstone(id);
        sql.deleteById.run(id);
        for (const listener of removalListeners) listener([...chats], id);
    };

    const removeChat = (jid: string | null): void => {
        if (!jid) return;
        for (const { id } of sql.chatIds.all(jid, jid) as { id: string }[]) remove(id, [jid]);
    };

    const saveContact = (contact: ContactInput): void => {
        const jid = norm(contact?.id);
        if (!jid) return;

        const lid = norm(contact.lid) ?? (isLidUser(jid) ? jid : null);
        const pn = norm(contact.phoneNumber) ?? (isPnUser(jid) ? jid : null);
        sql.putContact.run(jid, lid, pn, contact.name || null, contact.notify || null);

        if (Object.hasOwn(contact, "username")) {
            sql.setUsername.run(contact.username || null, jid, jid);
        }
    };

    const saveMessage = (msg: WAMessage): void => {
        const key = msg?.key;
        const chat = norm(key?.remoteJid);
        if (!chat || !key?.id) return;

        if (msg.pushName && !key.fromMe) {
            const id = norm(key.participant || key.remoteJid);
            const alt = norm(key.participant ? key.participantAlt : key.remoteJidAlt);
            if (id && (isPnUser(id) || isLidUser(id))) {
                saveContact({
                    id,
                    lid: alt && isLidUser(alt) ? alt : undefined,
                    phoneNumber: alt && isPnUser(alt) ? alt : undefined,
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
            global.logger?.warn({ id: key.id, error: (e as Error).message }, "Message not stored");
        }
    };

    const sameAuthor = (row: { participant?: string | null }, key: MessageKeyLike): boolean =>
        !row.participant ||
        !key.participant ||
        [key.participant, key.participantAlt].map(norm).includes(row.participant);

    const applyEdit = (key: MessageKeyLike, jid: string, edited: proto.IMessage): void => {
        const row = find(key, jid);
        if (!row || !sameAuthor(row, key) || !key.id) return;

        const { messageContextInfo } = proto.Message.decode(row.data);
        const data = proto.Message.encode({ ...edited, messageContextInfo }).finish();
        sql.setData.run(data, row.chat, key.id, key.fromMe ? 1 : 0);
    };

    interface MessageUpdate {
        key: MessageKeyLike;
        update: {
            message?: proto.IMessage | null;
            starred?: boolean | null;
            status?: number;
            pollUpdates?: {
                vote?: { selectedOptions?: Uint8Array[] };
                pollUpdateMessageKey?: MessageKeyLike;
                senderTimestampMs?: unknown;
            }[];
            eventResponses?: {
                eventResponseMessageKey?: MessageKeyLike;
                response?: { response?: string | number };
            }[];
        };
    }

    const updateMessage = ({ key, update }: MessageUpdate): void => {
        const jid = norm(key?.remoteJid);
        if (!jid || !key?.id) return;

        if (update.message === null) {
            remove(key.id, [jid, key.remoteJidAlt]);
            return;
        }

        if (update.starred !== undefined && update.starred !== null) {
            sql.setStarred.run(update.starred ? 1 : 0, key.id, key.fromMe ? 1 : 0, jid, jid);
        }

        const edited = update.message?.editedMessage?.message;
        if (edited) applyEdit(key, jid, edited);

        if (
            update.status !== undefined &&
            update.status >= proto.WebMessageInfo.Status.DELIVERY_ACK &&
            !isJidGroup(jid)
        ) {
            state.putAddon(jid, key.id, "status", jid, update.status);
        }

        for (const vote of update.pollUpdates || []) {
            const options = (vote.vote?.selectedOptions || []).map((o) =>
                Buffer.from(o).toString("base64")
            );
            const tsNum = num(vote.senderTimestampMs);
            state.putAddon(
                jid,
                key.id,
                "vote",
                actorOf(vote.pollUpdateMessageKey),
                JSON.stringify(options),
                tsNum ? Math.floor(tsNum / 1000) : null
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

    const saveChat = (chat: ChatInput): void => {
        const jid = norm(chat?.id);
        if (!jid) return;

        const prev = (sql.getChat.get(jid) as ChatRow | null) ?? ({} as ChatRow);
        const pick = (field: keyof ChatInput, column: keyof ChatRow): unknown =>
            Object.hasOwn(chat, field) ? num(chat[field]) : (prev[column] ?? null);

        sql.putChat.run(
            jid,
            chat.name || prev.name || null,
            pick("archived", "archived") as number | null,
            pick("pinned", "pinned") as number | null,
            pick("muteEndTime", "mute_until") as number | null,
            pick("unreadCount", "unread") as number | null,
            pick("locked", "locked") as number | null
        );
    };

    const link = (lid: string | null | undefined, pn: string | null | undefined): void => {
        if (!lid || !pn) return;
        sql.linkLid.run(norm(lid), norm(pn));
        sql.linkPn.run(norm(pn), norm(lid));
    };

    const each = <T>(list: T[] | null | undefined, task: (item: T) => void): void => {
        for (const item of list || []) task(item);
    };

    const toMessage = (row: MessageRow): WAMessage =>
        ({
            key: {
                remoteJid: row.chat,
                id: row.id,
                fromMe: !!row.from_me,
                ...(row.participant ? { participant: row.participant } : {}),
            },
            messageTimestamp: row.ts,
            message: proto.Message.decode(row.data),
        }) as WAMessage;

    const handlers: Record<string, (payload: never) => void> = {
        "messages.upsert": (({ messages }: { messages: WAMessage[] }) =>
            each(messages, saveMessage)) as (payload: never) => void,
        "messages.update": ((updates: MessageUpdate[]) => each(updates, updateMessage)) as (
            payload: never
        ) => void,
        "messages.delete": ((event: { all?: boolean; jid?: string; keys: MessageKeyLike[] }) => {
            if (event.all) return removeChat(norm(event.jid));
            each(event.keys, (key) => remove(key.id, [key.remoteJid, key.remoteJidAlt]));
        }) as (payload: never) => void,
        "messages.reaction": ((
            list: {
                key: MessageKeyLike;
                reaction?: { key?: MessageKeyLike; text?: string };
            }[]
        ) =>
            each(list, ({ key, reaction }) => {
                const chat = norm(key?.remoteJid);
                state.putAddon(
                    chat,
                    key?.id ?? null,
                    "reaction",
                    actorOf(reaction?.key) ?? null,
                    reaction?.text || null
                );
            })) as (payload: never) => void,
        "message-receipt.update": ((
            list: {
                key: MessageKeyLike;
                receipt?: {
                    userJid?: string;
                    receiptTimestamp?: unknown;
                    readTimestamp?: unknown;
                    playedTimestamp?: unknown;
                };
            }[]
        ) =>
            each(list, ({ key, receipt }) => {
                const chat = norm(key?.remoteJid);
                const who = norm(receipt?.userJid);
                const kinds: [string, unknown][] = [
                    ["delivered", receipt?.receiptTimestamp],
                    ["read", receipt?.readTimestamp],
                    ["played", receipt?.playedTimestamp],
                ];
                for (const [kind, ts] of kinds) {
                    if (ts)
                        state.putAddon(chat, key?.id ?? null, kind, who, 1, num(ts) ?? undefined);
                }
            })) as (payload: never) => void,
        "messaging-history.set": (({
            chats,
            contacts,
            messages,
            lidPnMappings,
        }: {
            chats: ChatInput[];
            contacts: ContactInput[];
            messages: WAMessage[];
            lidPnMappings: LidPnMapping[];
        }) => {
            each(chats, saveChat);
            each(contacts, saveContact);
            each(lidPnMappings, ({ lid, pn }) => link(lid, pn));
            each(messages, saveMessage);
        }) as (payload: never) => void,
        "chats.upsert": ((list: ChatInput[]) => each(list, saveChat)) as (payload: never) => void,
        "chats.update": ((list: ChatInput[]) => each(list, saveChat)) as (payload: never) => void,
        "chats.lock": (({ id, locked }: { id: string; locked: boolean }) =>
            saveChat({ id, locked })) as (payload: never) => void,
        "chats.delete": ((ids: string[]) =>
            each(ids, (id) => {
                const jid = norm(id);
                removeChat(jid);
                if (jid) sql.deleteChat.run(jid);
            })) as (payload: never) => void,
        "contacts.upsert": ((list: ContactInput[]) => each(list, saveContact)) as (
            payload: never
        ) => void,
        "contacts.update": ((list: ContactInput[]) => each(list, saveContact)) as (
            payload: never
        ) => void,
        "lid-mapping.update": ((event: LidPnMapping | LidPnMapping[]) =>
            each([event].flat(), ({ lid, pn }) => link(lid, pn))) as (payload: never) => void,
        "labels.edit": ((label: Parameters<StoreState["saveLabel"]>[0]) =>
            state.saveLabel(label)) as (payload: never) => void,
        "labels.association": (({
            association,
            type,
        }: {
            association: Parameters<StoreState["linkLabel"]>[0];
            type: string;
        }) => state.linkLabel(association, type === "add")) as (payload: never) => void,
    };

    const prune = (): void => {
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
            global.logger?.error({ error: (e as Error).message }, "Store prune failed");
        }
    }, PRUNE_EVERY_MS);
    timer.unref();

    const store: MessageStore = {
        state,

        bind(ev) {
            const emitter = ev as {
                on: (event: string, listener: (payload: unknown) => void) => void;
            };
            for (const [event, handle] of Object.entries(handlers)) {
                emitter.on(event, (payload) => {
                    if (closed) return;
                    try {
                        transaction(() => handle(payload as never));
                    } catch (e) {
                        global.logger?.error(
                            { event, error: (e as Error).message },
                            "Store write failed"
                        );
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
                let row = jid ? find(key, jid) : undefined;

                if (!row && lidMapping && jid) {
                    const other = isLidUser(jid)
                        ? await lidMapping.getPNForLID(jid)
                        : isPnUser(jid)
                          ? await lidMapping.getLIDForPN(jid)
                          : null;
                    if (other && !closed) {
                        const otherJid = norm(other);
                        if (otherJid) row = find(key, otherJid);
                    }
                }

                return row ? proto.Message.decode(row.data) : undefined;
            } catch (e) {
                global.logger?.error(
                    { id: key.id, error: (e as Error).message },
                    "Store read failed"
                );
                return undefined;
            }
        },

        find(chat, id) {
            if (closed || !id) return undefined;
            const jid = norm(chat);
            if (!jid) return undefined;
            const row = (sql.findById.get(id, jid, jid) as MessageRow | null) ?? undefined;
            return row && toMessage(row);
        },

        contact(jid) {
            if (closed || !jid) return undefined;
            return (sql.findContact.get(jid, jid, jid) as ContactRow | null) ?? undefined;
        },

        nameOf(jid) {
            const row = this.contact(jid);
            return row?.name || row?.notify || (row?.username ? `@${row.username}` : undefined);
        },

        statusJids(limit = 1000) {
            return closed
                ? []
                : (sql.statusJids.all(limit) as { jid: string }[]).map((row) => row.jid);
        },

        chat(jid) {
            if (closed) return undefined;
            const normalized = norm(jid);
            if (!normalized) return undefined;
            return (sql.getChat.get(normalized) as ChatRow | null) ?? undefined;
        },

        recent(chat, limit = 100) {
            if (closed) return [];
            const jid = norm(chat);
            if (!jid) return [];
            return (sql.recentMessages.all(jid, jid, limit) as unknown as MessageRow[]).map(
                toMessage
            );
        },

        lastMessages(chat) {
            const usable = this.recent(chat, 20).find(
                ({ key }) => key.fromMe || !isJidGroup(key.remoteJid ?? "") || key.participant
            );
            return usable ? [usable] : [];
        },

        remember(chat, id, message) {
            if (closed || !id) return;
            try {
                transaction(() =>
                    saveMessage({
                        key: { remoteJid: chat, id, fromMe: true },
                        message,
                    } as WAMessage)
                );
            } catch (e) {
                global.logger?.error({ id, error: (e as Error).message }, "Store write failed");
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

    return store;
}
