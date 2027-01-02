# Storage Design (Stage 0, revised)

Revised decision: **SQLite only** for both WhatsApp protocol storage and Liora application storage, with a bounded in-memory **Hot Store** in front of a SQLite **Cold Store**. PostgreSQL and Redis are deferred. User/customer databases and multi-tenant SaaS infrastructure are postponed.

## 1. WhatsApp protocol storage — SQLite via whatsapp-rust `SqliteStore`

- Use the built-in `SqliteStore::open("whatsapp.db")` (or `new_for_device(db, device_id)` for multi-account) as the `Backend` implementation. It persists the full protocol state required by the library: device record, Signal identities, sessions, prekeys, signed prekeys, sender keys, app-state sync keys/versions, and message secrets — all inside the library's own schema.
- The existing `session.db` (Baileys `useSqliteAuthState`) is **not** migrated byte-for-byte; the new store is created fresh by whatsapp-rust and re-authentication (QR / pairing code) is performed once on the new runtime. Old auth data is never deleted until the migration is verified (per the no-destructive-operations restriction).
- File permissions `0600` on the database file, as the current code already does for `store.db`.
- Backups and `DeviceStore::snapshot_db` are available for safe snapshotting.

## 2. Liora application storage — SQLite Cold Store

A single application database (e.g. `liora.db`, separate file from the protocol `whatsapp.db`) holding only what the migrated bot actually needs. The current `store.db` schema is the baseline: `messages` (chat, id, from_me, participant, alt, ts, starred, data BLOB — used for duplicate-claim and `getMessage`), `contacts` (jid, lid, pn, name, notify, username), `chats` (jid, name, archived, pinned, mute_until, unread, locked). Retention policies carry over: age-based pruning (default 14 days) and a row cap (default 100k messages), pruned periodically.

Deferred (not built now): conversation-history tables for an AI assistant, per-user session tables, customer/user databases, any SaaS/multi-tenant schema. These belong to the future AI architecture draft only.

## 3. Hot Store / Cold Store strategy

- **Hot Store (bounded, in-memory)**: the live working set — recent messages per chat for duplicate detection and `getMessage`, contact/chat lookups, group metadata cache, command/session state. Hard bounds on entry count and total estimated bytes; LRU or TTL eviction. Every hot entry is reconstructable from the Cold Store, so a hot eviction is always a recoverable cache miss, never data loss.
- **Cold Store (SQLite, authoritative for application data)**: all of the tables above. Writes go to SQLite (write-through), not only to the hot cache. SQLite in WAL mode with a bounded connection pool.
- **Protocol state is never in the Hot Store** — cryptographic/Signal state lives only in `SqliteStore`'s database, exactly as the library requires.
- On startup, the Hot Store is empty and warms lazily from SQLite. On shutdown it is dropped; nothing of value is lost.

## 4. Consistency and failure behavior

- Duplicate-message protection uses an atomic claim (`INSERT OR IGNORE` on the message primary key in SQLite, mirrored in the hot set) so a restart mid-processing cannot double-handle.
- SQLite unavailability at startup is fatal (no silent in-memory fallback for cold data); transient write errors are retried with bounded exponential backoff + jitter, then surfaced as structured errors.
- No Redis: the library's internal caches remain in-process and bounded (see evaluation doc); application-level caching is the Hot Store above.

## 5. Schema boundary rule

Protocol storage (`whatsapp.db`, library-owned schema) and application storage (`liora.db`, Liora-owned schema) remain in **separate files with separate schemas** — they are never merged into one ambiguous table set. When the future AI assistant lands, its conversation tables go into `liora.db` (or a then-decided store), never into the protocol database.
