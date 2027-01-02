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

## Stage 3 — command/plugin parity core: partially done

- `src/plugins.rs`: plugin registry mirroring the Bun plugin contract
  (name/aliases, Public/Owner gate, group_only, custom prefix, handler).
  Ported: `ping`, `menu`/`help`, `os`, `echo`/`msg`. Router (`commands.rs`)
  preserves `/` `!` `.` prefix semantics, self-mode, owner gating, and
  dedup-before-dispatch.
- Intentionally not ported: owner `eval`/`exec` (no message-triggered code
  execution), media/sticker/downloader plugins, call handling, webhook server —
  these need live-account verification and remain on the compatibility
  matrix as pending.

## Stage 4 — persistence verification: offline tests done

- `claim_survives_reopen_stage4_restart_recovery`: dedup claims persist across
  process restart (file-backed DB reopened, old id rejected, new id
  accepted). Hot Store rebuilds lazily from the Cold Store on startup.
- Live restart-with-connection recovery still requires an authorized test
  account.

## Stage 5 — offline hardening: partially done

- Stale-message filter (`is_stale`, 600s, mirroring the Bun bot's notify
  threshold) applied before dedup/dispatch.
- Concurrency tests: 64-way concurrent claims (exactly one winner per id, all
  distinct ids win), hot store stays within entry/byte caps under 500
  concurrent puts.
- Observability: `Client::memory_report()` / `resource_report()` logged at
  shutdown.
- CI: `.github/workflows/bot-rs.yml` (build, test, fmt --check, clippy -D
  warnings on Rust 1.95, path-scoped to `apps/bot-rs`).
- Verified locally: `cargo build` clean, `cargo fmt --check` clean,
  `cargo clippy --all-targets` 0 errors, `cargo test` 16/16.

## Not started / blocked

Stage 3 remainder (media/call/webhook plugins), live connection and
reconnect verification, and sustained-load soak/benchmarks — all require an
authorized test WhatsApp account (restricted).

## Stage 5 hardening increment (branch vibe/stage5-hardening-74dfdf)

- Bounded in-flight command tracking (semaphore, 64 permits) with a 10s
  `drain` at shutdown, mirroring the Bun bot's command-drain budget.
- Periodic (60s) `memory_report`/`resource_report` logging task.
- Prefix-parser edge-case tests (empty body, bare prefix, double prefix,
  leading space, case, trailing punctuation).
- Also carries the stale-message filter, concurrency tests, and
  `.github/workflows/bot-rs.yml` from the pre-merge branch tip (not in the
  #170 merge commit).
Verified: cargo build clean, cargo fmt --check clean, clippy 0 errors,
cargo test 17/17, LIORA_DRY_RUN smoke passes.
