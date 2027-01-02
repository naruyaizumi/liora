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
