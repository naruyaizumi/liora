# whatsapp-rust Evaluation (Stage 0)

Evaluation of `whatsapp-rust` **0.9.0** (crate `whatsapp-rust = "0.9"`, MSRV **Rust 1.95**) as the replacement WhatsApp transport for Liora, replacing Baileys 7.4 / Bun. Sources: docs.rs `whatsapp-rust/latest`, the official docs site, and the v0.9.0 release notes.

## Decision summary

| Topic | Decision |
| --- | --- |
| Transport library | `whatsapp-rust` 0.9.x, `Bot` facade (with `ClientBuilder` escape hatch) |
| Toolchain | Rust 1.95+, `tokio` 1 (`macros`, `rt-multi-thread`, `signal`) |
| Protocol storage | Built-in `SqliteStore` (SQLite) via the public `Backend` trait family |
| Application storage | SQLite Cold Store + bounded in-memory Hot Store |
| PostgreSQL / Redis | **Deferred** — not in scope for the migration |
| Interaction model | **Preserved**: command-prefix model and existing plugins are migrated, not redesigned |
| AI assistant | **Architecture drafted only** — no LLM integration or autonomous execution in this migration |

## Verified API surface (0.9.0)

- **Construction**: `Bot::builder().with_backend(SqliteStore::open("whatsapp.db").await?)` → `.on_qr_code(...)` → `.on_message(|ctx| ...)` → `.build().await?` → `bot.run().await`. Low-level `ClientBuilder` is a typestate over `<B, T, H, R>` = Backend, Transport, HttpClient, Runtime.
- **Events**: `on_message` delivers a `MessageContext` (`ctx.message.text_content()`, `ctx.reply(text)`). Lower level: `CallbackEventHandler` + `EventInterest`/`EventKind` (e.g. `EventKind::Messages`) + `EventDelivery::{BoundedConcurrent { capacity, max_concurrency }, Ordered, Concurrent}` — bounded, backpressure-aware dispatch.
- **Storage traits**: `Backend = SignalStore + AppSyncStore + ProtocolStore + DeviceStore (+ MsgSecretStore)`. `SignalStore` covers identities, sessions, prekeys, signed prekeys, sender keys. `DeviceStore` exposes `save/load/exists/create/snapshot_db` + `resource_report()`. Built-in backends: `SqliteStore` (multi-account via `new_for_device(db, id)`) and `InMemoryBackend`. **No native PostgreSQL backend exists** — irrelevant now that SQLite is the chosen protocol store, but a custom `Backend` remains the extension path if ever needed.
- **Caches**: `CacheStore` trait (`get/set/delete` over `(namespace, key)`, TTL from `CacheEntryConfig` in `CacheConfig`), with a documented Redis example. **Deferred with Redis**: 0.9.0's typed cache wrapper defaults to in-process caches; some internal coordination caches are process-local by design. Liora will use the library defaults (in-process, bounded) in this stage.
- **Diagnostics**: `Client::memory_report()` (`MemoryReport`: entry counts + estimated retained heap bytes, on-demand), `Client::resource_report()` (unified per-session estimate: client collections + storage page cache + transport TLS/noise buffers + HTTP pool + optional `AllocMeter` churn), `Client::stats()`, `DeviceStore::resource_report()`.
- **Auth**: QR via `on_qr_code`; pairing-code flow exists (exact callback name to confirm against crate source in Stage 2). PQXDH post-quantum Signal optional via `with_pq_signal_policy`.
- **Features**: optional `voip` (calls); with `default-features = false` a rustls crypto provider (`ring` or `aws-lc-rs`) must be enabled.

## Compatibility matrix (capability → status)

| Capability | whatsapp-rust 0.9.0 support | Migration status |
| --- | --- | --- |
| QR authentication | `on_qr_code` | Pending integration test |
| Pairing-code auth | Pair-code flow exists | Verify exact API in Stage 2 |
| Connection lifecycle / reconnect | `bot.run()` owns lifecycle; auto-reconnect semantics to confirm | Verify in Stage 2 |
| Message receive | `on_message` / `EventKind::Messages` | Pending |
| Text send / reply | `ctx.reply(text)` | Pending |
| Group mention detection | Structured message metadata available; detection logic is app-level | Build in app layer |
| Reply-to-quoted detection | Quoted-message metadata available | Build in app layer |
| Media download | Streaming download (constant memory), CDN reuse | Pending |
| Media upload / stickers | Media builders + WebP utilities; pack send to verify | Partially verified |
| Reactions / receipts | Supported (per release notes) | Pending |
| Protocol persistence | `SqliteStore` via `Backend` traits | **Selected** |
| Graceful shutdown | Host-side cancellation around `bot.run()`; verify shutdown API | Verify in Stage 2 |
| Resource reports | `memory_report` / `resource_report` / `stats` | Adopt for observability |

## Risks and unknowns

1. Exact 0.9.0 signatures for pairing-code callback, reconnect/terminal-disconnect semantics, and graceful shutdown must be confirmed against crate source before Stage 2.
2. Full method lists of `ProtocolStore` / `AppSyncStore` / `MsgSecretStore` matter only if the SQLite backend is ever swapped; with `SqliteStore` they are encapsulated.
3. Sticker pack sending and the `voip` call surface need API-level verification before migrating those features.
4. LID vs phone-number identity duality must be preserved in JID normalization and session identity.
5. `EventDelivery::BoundedConcurrent` backpressure behavior (drop vs queue) must be understood before relying on it for dedup/ordering.

## Explicitly out of scope (deferred)

- PostgreSQL protocol/application storage and Redis `CacheStore` adapters.
- Multi-tenant / customer database and SaaS infrastructure.
- LLM provider integration, agent runtime, memory system, autonomous execution.
- Any change to the production Bun/Baileys deployment.
