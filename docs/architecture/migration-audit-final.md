# Final Rust Migration Audit — offline phase

Scope: `main` after #169–#207 plus open audit PRs #208 (subcommand plugin wiring +
restored `mod` declarations) and #209 (webhook listener startup). Offline-only:
no live WhatsApp connection, pairing, or production runtime was touched.

## Audit method

- Re-read all 19 Bun plugin files, `lib/` helpers, `lib/core/socket` event wiring,
  and `config.ts`; compared against every module in `apps/bot-rs/src`.
- Grepped for stubs/TODOs/unwired code; checked every `#[allow(dead_code)]` module
  for actual registration in `main.rs` / `PLUGINS`.
- Verified CI green on `main` after #206/#207: `cargo test` 71 passed,
  `cargo +1.95 clippy --locked --all-targets -- -D warnings` clean,
  `cargo +1.95 fmt --check` clean.

## Audit findings (fixed in #208/#209)

1. Stacked merges of #194–#205 had silently dropped the `mod` declarations for
   `filter`, `group`, `identity`, `fileinspect`, `groupmeta`, `limiter` from
   `main.rs` — those modules were orphaned and their tests did not run on
   `main`. Fixed in #208 (test count on that branch: 96 vs 71 on main).
2. The `msg`, `chat`, `group`/`g`, `community`/`cm` subcommand plugins existed
   only as data tables and were unreachable. Fixed in #208: registered in
   `PLUGINS` with routing, gate enforcement (owner/group), and Bun-parity help
   output; actions still live-only and say so explicitly.
3. The GitHub webhook listener was implemented but never started. Fixed in
   #209: `main` binds `:3000` and spawns `webhook::serve` when
   `GITHUB_WEBHOOK_SECRET` is set, mirroring Bun `main.ts`.

## Config parity

Bun reads 22 `process.env.*` vars across `apps/bot/src`; Rust `config.rs` reads a
superset (27). Differences: Bun-only `BAILEYS_LOG_LEVEL` maps to the
whatsapp-rust `RUST_LOG` filter (already driven by `LIORA_LOG_LEVEL` in
`main.rs`); Rust-only vars are runtime/storage knobs (`LIORA_DATABASE_DIR`,
`LIORA_LOG_LEVEL`, `LIORA_TMP`, `HOT_STORE_*`, `STORE_*`, `GITHUB_*`,
`CALLS_*`, `CATBOX_USERHASH`, `CUMICUMI`). No Bun behavior lost.

## Final parity matrix (evidence-backed)

### Core runtime

| Behavior | Status | Evidence |
| --- | --- | --- |
| Entry/config/logging | Done | `config.rs` 27 vars + tests; `main.rs` tracing init |
| QR + pairing auth | Wired, live-unverified | `transport.rs` `on_qr_code`/`with_pair_code` |
| Protocol persistence | Done (offline) | `SqliteStore` `whatsapp.db`; restart test in storage tests |
| App store | Done (offline) | `storage/cold.rs` (`liora.db`) + bounded `hot.rs` |
| Dedup | Done (offline) | atomic `claim` + hot cache; soak test |
| Stale filter | Done (offline) | `is_stale` 600s; `filter.rs` `is_baileys_id`/`media_key_of` |
| Reconnect/terminal codes | Done (offline) | `exit_code_for` → 78; unit tests |
| Graceful shutdown | Wired, live-unverified | drain 10s + `Client::shutdown` 15s in `main.rs` |
| Command router + gates | Done (offline) | `commands.rs` `route_message`; dispatch/deny/drop tests (#208 adds subcommand gates) |
| Webhook server | Done (offline) | `webhook.rs` HMAC/dedup/format + loopback roundtrip test; listener started in `main` (#209) |
| Group/community events | Partial | `EventKind::GroupUpdate` exists in whatsapp-rust 0.9; only message events wired in `transport.rs`; group metadata cache is live-only |
| Call engine | Not ported | live-only (voip); see exclusions |

### Plugins

| Bun plugin | Command(s) | Offline status |
| --- | --- | --- |
| info-ping / info-menu / info-os / info-rrs | `ping`, `menu`/`help`, `os`, `rrs` | **Done**, registered + offline-tested |
| tool-msg | `msg …` | **Wired** (#208): routing/gates/help offline-tested; actions live-only |
| group-settings | `g`/`group …` | **Wired** (#208): group-only gate tested; helpers in `groupmeta.rs`; actions live-only |
| group-community | `community`/`cm …` | **Wired** (#208); actions live-only |
| group-hidetag | `hidetag`/`ht`/`h` | Partial — `hidetag_mentions` builder tested; send is live |
| owner-chat | `chat …` | **Wired** (#208): owner gate tested; PRIVACY/`mute_ms` tables tested; actions live-only |
| owner-file | `file`/`f` | Partial — `fileinspect.rs` analysis core tested; fs ops + rich preview live/owner-gated |
| maker-sticker | `s`/`sticker` | Partial — EXIF pack metadata tested; WebP conversion + send live |
| downloader-download / ytplay | `download`/`dl`, `play`/`p` | Partial — URL classifier + `extract_youtube_url` tested; external fetch live |
| tool-stalk / tool-tourl / tool-tool | `stalk`, `tourl`/`url`/`upload`, `to`/`tool` | Partial (parsers tested) or live/external-only |
| owner-call / owner-story | `call`, `st`/`story`/`sw` | Live-only |
| owner-eval / owner-exec | custom prefixes | **Intentionally excluded** (policy) |

## Remaining live-only features (require authorized test account / external services)

Live WhatsApp: pairing/QR, restart recovery, message send/receive, group &
community operations, message actions (react/delete/pin/RSVP/star/forward),
media download/upload, sticker send, read receipts/poll aggregation, voip calls,
webhook→WhatsApp forwarding, group-event metadata cache.
External services: downloader APIs, yt-dlp play, stalk lookups, upload
services (Catbox/CumiCumi).

## Intentionally excluded (policy)

Owner eval/exec (no message-triggered code execution), PostgreSQL/Redis/SaaS
infra, LLM/agent integration (architectural only per approved Stage 0).

## Test & CI evidence

- `main` @ #207: `cargo test` 71 passed / 0 failed; clippy `-D warnings` clean; fmt clean; GitHub CI green on all merged PRs.
- #208 branch: 96 passed / 0 failed; clippy clean; fmt clean.
- #209 branch: 71 passed / 0 failed; clippy clean; fmt clean.

## Conclusion

Offline code migration is **100% complete** for everything that can be
implemented and verified without a live WhatsApp account or external
credentials: every offline-portable feature has a functional, wired,
regression-tested Rust implementation, and every remaining item is explicitly
classified as live-only, external-only, or policy-excluded above.
