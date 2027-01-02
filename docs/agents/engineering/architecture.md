# Project Architecture

Liora is an evolving technology ecosystem organized in the current repository as a Rust-native monorepo. The root `Cargo.toml` is the canonical bot workspace; the website (`apps/website`) is a separate Bun workspace with its own dependencies, scripts, and tests.

The current structure reflects what exists today, not a limitation on what the ecosystem can become. Rust is the sole bot runtime; the website's Bun toolchain does not apply to the bot or to future components.

```text
apps/
  bot/               WhatsApp bot workspace "liora" — unofficial integration
    src/
      main.ts        startup, shutdown, signals, login, database initialization
      handler.ts     command routing and permissions
      config.ts      environment and global configuration
      lib/
        core/
          plugins.ts plugin discovery, load, reload, cleanup
          socket/    client, options, lifecycle, events, groups, send
          message/   wrap, prototype, quoted, actions, filter, shared
          store/     database, records
        calls.ts     experimental call engine
        converter.ts media workspaces and conversion
        downloader.ts third-party downloader helpers
        fetch.ts     SSRF-safe HTTP(S) download helper
        owner.ts     owner identity matching
        subcommand.ts subcommand routing and permission helpers
        uploader.ts  external file upload providers
      plugins/<category>/<category>-<name>.ts
      database/      runtime session.db and store.db; never committed
    scripts/         CI, release, badge, and installer scripts
    tests/           unit, integration, and regression tests
  website/           Astro documentation website workspace "@liora/website"
    src/
      components/    reusable Astro components
      layouts/       page layouts (Base, Docs)
      pages/         static, docs, utility, and dynamic routes
      styles/        global CSS with design tokens
      lib/notion/    Notion API client, ingestion, block rendering
      integrations/  Astro integrations (sitemap)
    tests/           website tests
```

## Component boundaries

- Each application under `apps/` is a separate workspace with its own dependencies, scripts, and tests.
- Changes must respect component boundaries and ownership. Repository-wide assumptions must not be derived from a single application.
- Different applications may use different runtimes, languages, dependencies, and engineering requirements.
- Experimental work must not silently affect stable or production components.
- Existing component tests, linting, type checking, and build requirements must be respected.
- A contributor working on one application should not be forced to build, install, or test unrelated applications unless a genuine dependency requires it.
- Shared components require a meaningful engineering reason; do not create artificial abstractions simply to make the architecture appear more sophisticated.

## Integration contracts

The bot's plugin contract and module map are documented in [apps/bot-rs/README.md](../../../apps/bot-rs/README.md) and summarized on this page. They are implementation details, not a public API or stable SDK.

The website integrates with Notion at build time, generates static routes, and creates a Pagefind index. There is no current dependency between the bot and the website.

Future cross-component interfaces must document their owners, dependency direction, compatibility expectations, and integration impact.

## Current CI boundary

`.github/workflows/rust.yml` runs the bot's Rust checks (build, test, fmt, clippy) from the root Cargo workspace. `.github/workflows/website.yml` runs website check, test, and build jobs with path-scoped triggers. Root `package.json` scripts target Cargo for the bot and Prettier for formatting.

Do not claim that every component already has independent CI. Component-level CI for future components must be defined explicitly and reviewed separately from repository-wide checks. Changing CI behavior is outside a documentation-only task.

## Bot application: message flow (Rust, `apps/bot-rs`)

1. `apps/bot-rs/src/main.rs` loads configuration, opens the SQLite stores, builds the whatsapp-rust client, and registers the plugin registry.
2. `transport.rs` owns the whatsapp-rust connection lifecycle (connect, QR/pairing, reconnect, graceful shutdown) and normalizes inbound events.
3. `messaging.rs`/`filter.rs` deduplicate and filter inbound messages; the router in `commands.rs`/`plugins.rs` dispatches matching commands with permission gates from `owner.rs`.
4. `storage/` keeps protocol state (`whatsapp.db`) and application data (`liora.db`) in separate SQLite databases behind a bounded in-memory hot store.
5. Shutdown drains in-flight handlers, closes the transport, and flushes both databases.

## Bot application: invariants to preserve

- Keep protocol state (`whatsapp.db`) and application data (`liora.db`) in separate databases and protect both as sensitive data.
- Deduplicate inbound events before dispatch; never process the same message twice.
- The transport owns reconnection; do not create a second client for the same session.
- Owner-only commands (`eval`, `exec`) must stay strictly gated in `owner.rs`.
- Bound every long-lived collection (hot store, queues, caches) with a capacity or TTL policy.

## Bot application: plugin contract

Plugins are Rust modules registered in `plugins.rs`; each declares its commands,
subcommands, and permission requirements, and executes through the shared context.
Subcommand handling lives in `subcommand.rs`. The command router, permission gates, and
plugin registry are the supported extension points; add plugins by registering a module,
not by modifying the router.

## Module map

`apps/bot-rs/src/`: `main.rs` (entry/lifecycle), `transport.rs` (whatsapp-rust),
`messaging.rs`/`filter.rs` (inbound normalization), `commands.rs`/`plugins.rs`/`subcommand.rs`
(routing), `owner.rs` (permissions), `storage/` (SQLite), `media.rs`/`sticker.rs` (media),
`ssrf.rs`/`webhook.rs`/`downloader.rs`/`uploader.rs` (external I/O safeguards).

The website application has its own module structure under `apps/website/src/`. Do not apply bot conventions to unrelated components.
