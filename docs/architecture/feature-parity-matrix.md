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
| Stale filter | `isStale` (120s/600s) | Done — 600s `is_stale`; `is_baileys_id` + `media_key_of` (MEDIA_TYPES) ported (#205) | None |
| Reconnect / terminal codes | `handleDisconnect`, exit 78 | **Done (offline)** — `exit_code_for` maps terminal WS codes to 78 (#184) | Live reconnect test |
| Graceful shutdown | bounded drains, SIGINT/SIGTERM/SIGHUP | Done — semaphore drain 10s + `Client::shutdown` 15s | Live test |
| Command router | prefix `/ ! .`, custom prefixes, gates | **Done** — router, `gate_check`, subcommand `Router`, owner identity matching (#175/#182/#189) | Port all plugins (below) |
| Webhook server (GitHub) | `lib/webhook.ts` | **Done (offline)** — HMAC verify, dedup, formatting, POST handler + loopback listener roundtrip test; listener now started in `main` on :3000 when `GITHUB_WEBHOOK_SECRET` is set (#209) | Live forward to WhatsApp |
| Call engine | `lib/calls.ts` (baileys-voip) | Not ported (whatsapp-rust `voip` feature) | Live verification required |
| Media download/upload | `downloadMediaMessage`, `lib/uploader.ts` | Partial — SSRF guard + filename extraction offline-tested (`ssrf.rs`: `is_blocked_address`, `file_name_from`); streaming download exists in lib | Port safe-fetch plumbing + send/receive media path; live test |

## Plugins (15)

| Plugin (Bun) | Command(s) | Gates | Rust status | Remaining work |
| --- | --- | --- | --- | --- |
| info-ping | `ping` | public | **Done** (offline-tested) | — |
| info-menu | `menu`, `help` | public | **Done** — registry-driven categories, offline-tested | — |
| info-os | `os` | public | **Done** | — |
| info-rrs | `rrs` | public | **Done** — RSS + `Client::memory_report`, byte formatting offline-tested | Live RSS under load |
| tool-msg | `msg` subcommands (info/react/delete/pin/RSVP/poll…) | mixed owner/admin/manage | **Wired** — `msg` registered in router; subcommand table + gates (`msgaction.rs`) and routing/gates offline-tested (#208) | Live react/delete/pin/RSVP/info actions |
| tool-stalk | `stalk` | public | Partial — `clean_username` offline-tested (`downloader.rs`) | External lookups — needs network + live |
| tool-tool | `to`, `tool` | public | Not ported | Mostly live client ops (presence, block, etc.) |
| tool-tourl | `tourl`, `url`, `upload` | public | Partial — upload-service response parsers offline-tested (#193, `uploader.rs`) | External upload HTTP calls — live/external only |
| group-hidetag | `hidetag`, `ht`, `h` | group+admin | Partial — `hidetag_mentions` builder offline-tested (#181) | Group metadata + mention send (live) |
| group-settings | `g`, `group` | group, subcommands | **Wired** — `group` plugin registered (group-only gate tested, #208); helpers in `groupmeta.rs` offline-tested | Live group metadata ops |
| group-community | `community`, `komunitas`, `cm` | group | **Wired** — `community` plugin registered (group-only gate tested, #208); helpers offline-tested | Live community ops |
| maker-sticker | `s`, `sticker`, `stic` | public | Partial — EXIF pack metadata builder offline-tested (#185) | WebP conversion + media send (live) |
| downloader-download | `download`, `dl` | public | Partial — URL classifier offline-tested (#183) | External API fetch + media send (live/external) |
| downloader-ytplay | `play`, `p` | public | Partial — `extract_youtube_url` (YT_REGEX) offline-tested in `downloader.rs` | yt-dlp fetch + opus send (live/external) |
| owner-call | `call` | owner | Not ported | voip feature; live only |
| owner-chat | `chat` subcommands | owner | **Wired** — `chat` plugin registered (owner gate tested, #208); PRIVACY/`mute_ms`/subcommand table offline-tested (`owner.rs`) | Live app-state calls |
| owner-file | `file`, `f` | owner | Partial — pure analysis helpers offline-tested (`fileinspect.rs`: parse_target, split_parts, lang_of, format_size/mode, signature, ago, import_sources, js_insights, insights, text_stats, indent_style) | Rich-preview message build + fs ops + save/rollback — owner-gated, live |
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
