# Storage Design (Stage 0, revised)

Revised decision: **SQLite only** for both WhatsApp protocol storage and Liora application storage, with a bounded in-memory **Hot Store** in front of a SQLite **Cold Store**. PostgreSQL and Redis are deferred. User/customer databases and multi-tenant SaaS infrastructure are postponed.

## 1. WhatsApp protocol storage — SQLite via whatsapp-rust `SqliteStore`

- Use the built-in `SqliteStore::open("whatsapp.db")` (or `new_for_device(db, device_id)` for multi-account) as the `Backend` implementation. It persists the full protocol state required by the library: device record, Signal identities, sessions, prekeys, signed prekeys, sender keys, app-state sync keys/versions, and message secrets — all inside the library's own schema.
- The existing `session.db` (Baileys `useSqliteAuthState`) is **not** migrated byte-for-byte; the new store is created fresh by whatsapp-rust and re-authentication (QR / pairing code) is performed once on the new runtime. Old auth data is never deleted until the migration is verified (per the no-destructive-operations restriction).
- File permissions `0600` on the database file, as the current code already does for `store.db`.
- Backups and `DeviceStore::snapshot_db` are available for safe snapshotting.

## 2. Liora application storage — SQLite Cold Store

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:73d5168312d39dff11029a6a042d5c6c650c835f177465ecc94f8baa6cdeae0a -->

The application database (e.g. `liora.db`) is separate from the protocol database `whatsapp.db`. Use the following `store.db` tables as the migration baseline:

- `messages`: chat, id, from_me, participant, alt, ts, starred, and data BLOB. Upserts and history sync populate this table for message lookup and `getMessage`. Periodic age pruning removes unstarred rows after the configured retention period (default 14 days); the row cap (default 100,000) applies to all messages.
- `contacts` (jid, lid, pn, name, notify, username) and `chats` (jid, name, archived, pinned, mute_until, unread, locked): retain these records without age pruning.
- `settings` (scope, name, value): retain until explicitly removed, including group auto-delete settings.
- `addons` (chat, id, kind, actor, value, ts): store per-message reactions, receipts, and votes for message tools. Prune by the configured message retention period and remove the associated addons when a message is tombstoned.
- `deleted` (id, ts): keep deletion tombstones for 30 days.
- `processed` (chat, id, ts): store processing claims independently of message rows. Prune claims older than two days.
- `labels` (id, name, color) and `label_links` (label, chat, message): no age pruning; remove associations on unlink or label deletion.
- `cache` (ns, key, value, expires): keep values until their stored expiry or explicit invalidation.

<!-- /coderabbit-ai-generated:v1 -->

Deferred (not built now): conversation-history tables for an AI assistant, per-user session tables, customer/user databases, any SaaS/multi-tenant schema. These belong to the future AI architecture draft only.

## 3. Hot Store / Cold Store strategy

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:16175851c35115a7fdfab9e69c0adba1427a100dc1adac8936fbb8c6aea826b8 -->

- **Hot Store (bounded, in-memory)**: cache recent messages for `getMessage`, contact and chat lookups, and group metadata. Enforce entry and byte caps with LRU or TTL eviction. Refill persisted application entries from the Cold Store.
- Group metadata is fetched from the transport on a cache miss, including after eviction or restart. Cache participant identities and administrator roles from the response. If the fetch fails on a miss, treat roles as unknown and deny commands that require the missing administrator status.
- **Cold Store (SQLite, authoritative for application data)**: all of the tables above. Writes go to SQLite (write-through), not only to the hot cache. SQLite in WAL mode with a bounded connection pool.
- **Protocol state is never in the Hot Store** — cryptographic/Signal state lives only in `SqliteStore`'s database, exactly as the library requires.
- The Hot Store starts empty, fills on demand from SQLite or the transport as described above, and is dropped on shutdown.

<!-- /coderabbit-ai-generated:v1 -->

## 4. Consistency and failure behavior

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a4284ccb427b5824d4885d17dc91542139eb809033df22579377933e8888bd62 -->

- Atomically claim processing with `INSERT OR IGNORE` into `processed`, keyed by `(chat, id)`. Run the handler only when the claim inserts a row. A previously stored message can still be claimed. The persisted claim suppresses another attempt across restarts until it is pruned; it does not guarantee the handler completed.

<!-- /coderabbit-ai-generated:v1 -->
- SQLite unavailability at startup is fatal (no silent in-memory fallback for cold data); transient write errors are retried with bounded exponential backoff + jitter, then surfaced as structured errors.
- No Redis: the library's internal caches remain in-process and bounded (see evaluation doc); application-level caching is the Hot Store above.

## 5. Schema boundary rule

Protocol storage (`whatsapp.db`, library-owned schema) and application storage (`liora.db`, Liora-owned schema) remain in **separate files with separate schemas** — they are never merged into one ambiguous table set. When the future AI assistant lands, its conversation tables go into `liora.db` (or a then-decided store), never into the protocol database.
