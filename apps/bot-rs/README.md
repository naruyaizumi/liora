# liora-bot-rs — Liora WhatsApp bot (Rust runtime)

Rust migration of the Liora WhatsApp bot (`apps/bot`, Bun/Baileys) onto
[whatsapp-rust](https://github.com/oxidezap/whatsapp-rust) 0.9. Status: **Stage 1+2
in progress** — runtime foundation and WhatsApp transport are implemented; plugin
feature parity (Stage 3) is not. The Bun bot remains the production deployment until
the migration is verified. See `docs/architecture/` for the approved plan.

## Requirements

- Rust 1.95+ (MSRV of whatsapp-rust 0.9), Cargo
- Tokio multi-thread runtime

## Build and test

```bash
cd apps/bot-rs
cargo build
cargo test
```

## Run

Configuration is environment-based (same variable names as the Bun bot's `.env`):

| Variable | Meaning |
| --- | --- |
| `OWNERS` | Comma-separated owner phone numbers (owner-gated commands) |
| `PAIRING_NUMBER` | Phone number for pairing-code linking on first run |
| `PAIRING_CODE` | Optional custom 8-char pairing code |
| `SELF` | `true` = private mode (owners only) |
| `LIORA_LOG_LEVEL` | silent/error/warn/info/debug/trace |
| `LIORA_DATABASE_DIR` | Directory for `whatsapp.db` (protocol) and `liora.db` (app data) |
| `STORE_RETENTION_DAYS` / `STORE_MAX_MESSAGES` | Cold Store retention (default 14 days / 100k rows) |
| `HOT_STORE_MAX_ENTRIES` / `HOT_STORE_MAX_BYTES` | Hot Store bounds (default 10k / 16 MiB) |
| `LIORA_DRY_RUN` | `1` = build config/stores/transport and exit before connecting |

```bash
LIORA_DRY_RUN=1 LIORA_DATABASE_DIR=/tmp/liora ./target/debug/liora-bot-rs   # offline smoke test
OWNERS=6281... PAIRING_NUMBER=... ./target/debug/liora-bot-rs                # real run (test account only)
```

No real-account pairing, messaging, or production deployment is authorized by this
workspace. Use a dedicated test account.

## Layout

- `src/main.rs` — entry point, lifecycle, graceful shutdown (SIGINT/SIGTERM/SIGHUP)
- `src/config.rs` — env configuration
- `src/storage/cold.rs` — SQLite Cold Store (diesel; app schema: messages/contacts/chats)
- `src/storage/hot.rs` — bounded in-memory Hot Store (entry + byte caps, FIFO eviction)
- `src/messaging.rs` — normalized inbound/outbound messages (transport-independent seam)
- `src/commands.rs` — prefix command router + gates (Stage 3 expands to full plugins)
- `src/transport.rs` — whatsapp-rust `Bot`: QR/pairing auth, bounded event delivery, send, shutdown

Protocol (Signal) state lives only in `whatsapp.db` via whatsapp-rust's
`SqliteStore`; application data lives only in `liora.db`.
