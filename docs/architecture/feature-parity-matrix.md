# Feature Parity Matrix — Bun/Baileys → Rust/whatsapp-rust

Baseline: `main` after #169–#179. Every row lists the Bun behavior, the Rust status,
and what remains. "Offline-verified" means unit/integration-tested without a live
WhatsApp account. Nothing here is claimed live-verified.

## Core runtime behaviors

| Behavior | Bun implementation | Rust status | Remaining work |
| --- | --- | --- | --- |
| Entry, config, logging | `main.ts`, `config.ts`, `.env` | Done — `config.rs` (from_vars), tracing | None |
| Auth: QR + pairing code | `useSqliteAuthState`, `pair()`/`showQr()` | Wired — `transport.rs` (`on_qr_code`, `with_pair_code`) | Live pairing test (restricted) |
| Protocol persistence | `session.db` via Baileys | Done — `SqliteStore` (`whatsapp.db`) | Live restart test (restricted) |
| App store | `store.db` (messages/contacts/chats, retention) | Done — `liora.db` Cold Store + bounded Hot Store | None offline |
| Dedup | `store.state.claim` | Done — atomic `claim` + hot cache; restart-tested | None |
| Stale filter | `isStale` (120s/600s) | Done — 600s `is_stale` | None |
| Reconnect / terminal codes | `handleDisconnect`, exit 78 | Partial — `bot.run()` owns lifecycle; terminal-reason mapping not yet wired | Verify `RunCompletionReason` mapping, live test |
| Graceful shutdown | bounded drains, SIGINT/SIGTERM/SIGHUP | Done — semaphore drain 10s + `Client::shutdown` 15s | Live test |
| Command router | prefix `/ ! .`, custom prefixes, gates | Done — `commands.rs` + `plugins.rs`, `gate_check` tested | Port all plugins (below) |
| Webhook server (GitHub) | `lib/webhook.ts` | Not ported | Port (offline-testable HTTP server) |
| Call engine | `lib/calls.ts` (baileys-voip) | Not ported (whatsapp-rust `voip` feature) | Live verification required |
| Media download/upload | `downloadMediaMessage`, `lib/uploader.ts` | Partial — streaming download exists in lib; no port yet | Port send/receive media path; live test |

## Plugins (15)

| Plugin (Bun) | Command(s) | Gates | Rust status | Remaining work |
| --- | --- | --- | --- | --- |
| info-ping | `ping` | public | **Done** (offline-tested) | — |
| info-menu | `menu`, `help` | public | **Done** — registry-driven categories, offline-tested | — |
| info-os | `os` | public | **Done** | — |
| info-rrs | `rrs` | public | **Done** — RSS + `Client::memory_report`, byte formatting offline-tested | Live RSS under load |
| tool-msg | subcommands (info/react/delete/pin/RSVP/poll…) | mixed owner/admin/manage | Not ported | Needs live client calls; port pure helpers (poll parsing) offline |
| tool-stalk | `stalk` | public | Not ported | External lookups — needs network + live; document only |
| tool-tool | `to`, `tool` | public | Not ported | Mostly live client ops (presence, block, etc.) |
| tool-tourl | `tourl`, `url`, `upload` | public | Not ported | External upload services — document only |
| group-hidetag | `hidetag`, `ht`, `h` | group+admin | Not ported | Port mention-list builder (offline); send needs live |
| group-settings | `g`, `group` | group, subcommands | Not ported | Live group metadata ops |
| group-community | `community`, `komunitas`, `cm` | group | Not ported | Live community ops |
| maker-sticker | `s`, `sticker`, `stic` | public | Not ported | WebP muxing + media send; offline: pack metadata builder; live: send |
| downloader-download | `download`, `dl` | public | Not ported | URL fetch + media send; offline: URL validation; live: fetch/send |
| downloader-ytplay | `play`, `p` | public | Not ported | yt-dlp external; document only |
| owner-call | `call` | owner | Not ported | voip feature; live only |
| owner-chat | (chat privacy subcommands) | owner | Not ported | Live app-state ops |
| owner-file | `file`, `f` | owner | Not ported | Server file manager; offline: path-safety helpers; live: fs ops — owner-gated |
| owner-story | `st`, `story`, `sw` | owner | Not ported | Status broadcast; live only |
| owner-eval | `=> ` / `> ` custom prefix | owner | **Intentionally not ported** | No message-triggered code execution (policy) |
| owner-exec | `$ ` custom prefix | owner | **Intentionally not ported** | Same policy |

## Explicitly out of scope (per approved architecture)

PostgreSQL/Redis, multi-tenant/SaaS, customer DB, LLM integration, autonomous agent
execution, conversation memory. Owner eval/exec stay unported by policy.

## Verification legend

- Offline-verified: unit/integration test executed in CI (cargo test).
- Wired, live-unverified: code path exists; needs authorized test account.
- Not ported: no Rust implementation yet.
