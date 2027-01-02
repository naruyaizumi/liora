# Runtime Design (Stage 0, revised)

Modular Rust application design for Liora on whatsapp-rust 0.9.0, SQLite-only storage with a bounded Hot Store, and the **existing command-based interaction model preserved**. The future AI assistant is drafted as an architecture only — no LLM integration.

## Module boundaries

| Module | Responsibility |
| --- | --- |
| `transport` | whatsapp-rust `Bot`/`Client`: auth (QR/pairing), event subscriptions (`on_message`, `CallbackEventHandler`, bounded `EventDelivery`), sending, reconnect, shutdown. Contains **no** application or AI logic. |
| `messaging` | Normalized inbound/outbound message types (chat, sender, participant, LID/PN variants, quoted metadata, mentions, media refs). This is the seam for any future intelligence layer. |
| `application` | Lifecycle: config, logging (`tracing`), startup, graceful shutdown (SIGTERM/SIGINT, bounded drains), signal handling, exit codes. |
| `commands` | The preserved interaction model: prefix parser, plugin registry, permission gates (owner/group/admin/botAdmin), `dfail` notices, handler hot-reload. Replaces `handler.ts` + `lib/core/plugins.ts` semantics 1:1. |
| `plugins` | Migrated plugin implementations (info, tool, group, downloader, maker, owner). Owner-only plugins (eval/exec) remain strictly owner-gated. |
| `storage` | Cold Store (SQLite: protocol DB via `SqliteStore`, application DB) + bounded in-memory Hot Store. See `storage-design.md`. |
| `identity` | JID normalization, LID↔PN mapping, owner resolution (from config), bot's own identity. |
| `media` | Streaming download (constant memory), upload, sticker/WebP handling. |
| `observability` | `tracing` logs, `memory_report()`/`resource_report()`/`stats()` collection, process metrics (RSS, threads, FDs, tasks), PII-safe logging. |

## Data flow

1. `transport` receives an event → `messaging::InboundMessage` (normalized, deduplicated via storage claim).
2. `commands` router matches prefix + plugin gates → executes plugin with a context equivalent to the current `PluginContext`.
3. Outbound: plugin → `messaging::OutboundMessage` → `transport` send (`ctx.reply`-style APIs).
4. All application state persists through `storage` (write-through Cold Store, bounded Hot Store); protocol state persists only in `SqliteStore`.

## Lifecycle

- Startup: config → logging → open protocol store + application store → build `Bot` → register handlers → run.
- Shutdown: stop accepting events → bounded drain of in-flight commands (current 10s budget) → plugin cleanup (5s) → disconnect (5s) → close stores. Terminal disconnect codes exit 78 as today.

## Performance design

- Bounded `EventDelivery::BoundedConcurrent` for event dispatch; bounded channels everywhere; no unbounded queues.
- Hot Store with entry-count and byte caps + LRU/TTL eviction; never authoritative.
- Streaming media; no full-history loads; retention + row caps in Cold Store.
- Baselines first (idle, sustained messaging, groups, media, reconnect cycles), then budgets; soak tests required before any production claim.

## Future AI assistant (draft only — no implementation)

The design reserves the following seams so the future assistant can be added **without rewriting the transport**:

- `messaging::InboundMessage` is the provider-independent input the intelligence layer would consume.
- A future `sessions` module would resolve `account_id + (group_jid +) participant_jid` identities; its tables are deliberately **not** built now (user/customer DB postponed).
- A future `intelligence` module (LLM gateway, agent runtime, memory, tools) would sit behind `messaging` and never be referenced from `transport` or `commands` internals.
- Interaction model evolution (natural language, group mention/reply-to-bot gating) is a product decision for that future stage; the command router remains the shipping interaction model until then.

Nothing in this draft is implemented in Stages 1–5.

## Post-migration improvement phase (advanced, offline-verified)

Applied after the Stage 3 parity merge, each in a focused PR with tests + clippy + fmt:

- **Plugin architecture**: `plugins.rs` split into `plugins/{mod,info,tools,groups,owner,download,maker}.rs` — registration/metadata in `mod.rs`, handlers per category; fixed a real routing bug (`echo`'s `msg` alias shadowed the `msg` plugin, #211/#217).
- **Pure routing core**: `router.rs` extracted from `commands.rs` (gate/parse/route/log, no async) — #215.
- **whatsapp-rust 0.9.0 capabilities** (all verified against installed source): explicit bounded `CacheConfig` (group/device/recent/retry TTL+capacity; LID↔PN left at library default per crate docs) — #212; `on_event_for` observability for `GroupUpdate`/`Receipt`/`ServerAck` — #214; `Client::stats()` added to periodic `memory_report`/`resource_report` metrics — #212.
- **Error classification**: `exit_code_for` now classifies close codes via `diag::classify_close_code` — #214.
- **Hot-path performance**: dedup before `InboundMessage` normalization; clone-free `HotStore::contains`; single-clone `put` — #213.
- **Reliability**: per-handler 30s dispatch timeout — #219; SQLite pragmas (WAL/foreign_keys/synchronous + `busy_timeout=5000`) applied to *every* pooled connection via `connection_customizer` — #218.
- **Production build**: `[profile.release]` thin-LTO/strip — #216.
- **Command surface parity**: all 19 Bun commands registered with Bun-matching gates and usage replies; actions remain explicitly live/external-only — #217.

Test evidence: 96 tests on `main` at audit end; 98 on the stacked improvement branches; clippy `-D warnings` and rustfmt clean on every PR.
