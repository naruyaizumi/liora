# Stage 1+2 implementation status

Branch: `vibe/stage1-2-rust-runtime-transport-74dfdf`. Scope: Stages 1–2 of
`docs/architecture/migration-plan.md` (from PR #169), implemented in `apps/bot-rs`.

## Stage 1 — Rust runtime foundation: done, verified offline

- Crate `liora-bot-rs` (edition 2021, rust-version 1.95): whatsapp-rust 0.9, tokio 1
  (macros/rt-multi-thread/signal), tracing + tracing-subscriber, diesel 2.4 (sqlite,
  shares libsqlite3-sys with whatsapp-rust's SqliteStore), parking_lot.
- `src/config.rs` — env config mirroring `.env.example` (OWNERS, PAIRING_NUMBER,
  PAIRING_CODE, SELF, log level, DB dir, retention, hot-store bounds).
- `src/main.rs` — lifecycle: config → logging → stores → transport; SIGINT/SIGTERM/
  SIGHUP graceful shutdown with `Client::shutdown` + bounded await (15s).
- `src/storage/cold.rs` — SQLite Cold Store (diesel): messages/contacts/chats schema,
  WAL, atomic duplicate `claim` via `INSERT OR IGNORE`, age+row-cap `prune`.
- `src/storage/hot.rs` — bounded in-memory Hot Store (entry-count + byte caps, FIFO
  eviction, never authoritative).

Verification: `cargo build` clean (0 warnings); `cargo test` — 10 passed, 0 failed;
offline smoke run `LIORA_DRY_RUN=1 LIORA_DATABASE_DIR=/tmp/liora-smoke` starts,
creates `whatsapp.db` (protocol, library schema) and `liora.db` (app schema), builds
and wires the Bot, and exits before any network connection.

## Stage 2 — WhatsApp transport: implemented, not yet live-verified

- `src/transport.rs` — `Bot::builder().with_backend(SqliteStore::open(...))`,
  `EventDelivery::BoundedConcurrent { capacity: 256, max_concurrency: 8 }`,
  `on_qr_code`, `with_pair_code`/`on_pair_code`/`on_pair_code_error`, `on_connected`,
  `on_logged_out`, `on_message`; `bot.run()`; graceful shutdown via `Client::shutdown`.
- `src/messaging.rs` — normalized `InboundMessage` (chat/sender/sender_alt/LID-PN,
  is_group/is_from_me, text, structured mentions, quoted refs); `text_outbound`.
- `src/commands.rs` — prefix router preserving `/` `!` `.` semantics, command
  registry with Public/Owner gates, self-mode; `ping`/`menu` prove the path.
  Full plugin parity is Stage 3.

Not verified (restricted — no real-account pairing/messaging in this environment):
actual connection, QR/pairing flow against WhatsApp, live message exchange,
reconnect behavior. These require an authorized test account.

## Not started

Stage 3 (plugin feature parity), Stage 4 (restart/persistence verification),
Stage 5 (concurrency/performance soak + benchmarks).
