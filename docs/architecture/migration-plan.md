# Migration Plan (Stage 0, revised)

Incremental migration from Bun/Baileys to Rust/whatsapp-rust 0.9.0. Revised decisions applied: **SQLite-only storage (Hot Store + Cold Store), no PostgreSQL/Redis, command-based interaction model preserved, existing features migrated, AI assistant architecture drafted only (no LLM integration).** No destructive changes to the production Bun deployment at any stage.

## Stage 0 — Research and architecture audit (this stage)

- Audit existing Liora and whatsapp-rust 0.9.0; produce the four documents in `docs/architecture/`.
- Deliverables: `whatsapp-rust-evaluation.md`, `migration-plan.md` (this file), `storage-design.md`, `runtime-design.md`.
- **Gate**: human review/approval of these documents. No code changes.

## Stage 1 — Rust runtime foundation

- New Rust workspace (separate from `apps/bot`; the Bun app stays untouched and deployed).
- `Cargo.toml` with `whatsapp-rust = "0.9"`, `tokio` 1 (`macros`, `rt-multi-thread`, `signal`), `sqlx`/`rusqlite` (or the store stack chosen for the Cold Store), `tracing` for structured logging.
- Config loading (env-based, mirroring `.env.example` semantics), structured logging, application lifecycle, graceful shutdown (SIGTERM/SIGINT, bounded drains, mirroring current 10s/5s budgets).
- SQLite infrastructure: protocol DB via `SqliteStore`, application DB with the migrated schema + migrations, WAL mode, bounded pool; bounded in-memory Hot Store with eviction and byte caps.
- Deliverable: a compilable, testable Rust binary that starts, loads config, opens both stores, and shuts down cleanly.

## Stage 2 — WhatsApp transport migration

- Integrate whatsapp-rust `Bot`: QR + pairing-code auth (new pairing on the new runtime; old auth data preserved until verified), `on_message`/`CallbackEventHandler` event wiring with `EventDelivery::BoundedConcurrent`, reconnect and terminal-disconnect handling matching current semantics (loggedOut/forbidden/multideviceMismatch/connectionReplaced are terminal; exit code 78 behavior preserved).
- Normalized message types mirroring the current `SerializedMessage` (chat, sender, mtype, quoted, participant/LID/PN variants), message sending/reply, group metadata, reactions, read receipts, media download (streaming) and upload.
- Verify direct and group behavior against a test account.
- Deliverable: the Rust binary can connect, pair, and exchange messages.

## Stage 3 — Feature migration (command model preserved)

- Port the command router **as-is**: prefix matching (`/^[/!.]/` semantics, custom prefixes), plugin registry, `owner`/`group`/`admin`/`botAdmin` gates, `dfail` notices, duplicate/stale/moderation filters, auto-read/typing, hot-reload of handler and plugins where feasible.
- Port plugins incrementally from `src/plugins/{info,tool,group,downloader,maker,owner}`: info/tool/group first, then media (sticker maker, downloader), then owner-only plugins (eval/exec stay owner-gated, never reachable via natural language).
- Port webhook server and call handling only after their whatsapp-rust equivalents are verified (`voip` feature for calls).
- Deliverable: feature parity with the current bot on the new transport, evidenced by the regression suite.

## Stage 4 — Persistence verification

- Restart recovery: protocol session restored from `SqliteStore`, application state from the Cold Store, Hot Store rebuilt lazily.
- Duplicate-claim atomicity across restarts; retention/pruning; snapshot/backup path.
- Deliverable: verified persistent operation.

## Stage 5 — Validation and performance hardening

- Unit, integration, regression, and concurrency tests (simultaneous users/groups, store pressure, reconnect during processing).
- Memory soak tests using `Client::memory_report()` / `resource_report()` / `stats()` plus process-level RSS/threads/FDs/tasks; Hot Store bound enforcement; establish baselines, then budgets. No uncontrolled growth under sustained load.
- Security review: no secrets in logs, untrusted message input, owner-command isolation.
- Deliverable: documented, executed test and benchmark evidence.

## Future AI assistant (draft only — NOT in this migration)

The runtime design reserves a clean seam (normalized inbound messages → application-level message interface) so a future intelligence layer can be added without touching the transport. No LLM provider, tool execution, memory system, or autonomous behavior is implemented now. See `runtime-design.md` §"Future AI assistant (draft)".

## Restrictions (unchanged)

No production deployment, no production account pairing/logout, no real-account messaging without explicit authorization, no destructive DB operations, no deletion of old source or auth data before verification, no force-push, no merges, no production secret changes. Use test accounts and controlled integration tests.
