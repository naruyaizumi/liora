# Project Architecture

Liora is an evolving technology ecosystem organized in the current repository as a Bun workspaces monorepo. The root holds workspace configuration, documentation, and repo-wide tooling; each current application lives under `apps/` as a separate workspace with its own dependencies, scripts, and tests.

The current structure reflects what exists today, not a limitation on what the ecosystem can become. Bun and ESM describe current tooling, not a mandatory central runtime or language for every component.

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

The bot's internal plugin and utility contracts are documented in [docs/PLUGINS.md](../../PLUGINS.md) and [docs/API.md](../../API.md). They are implementation details, not a public HTTP API or stable SDK.

The website integrates with Notion at build time, generates static routes, and creates a Pagefind index. There is no current dependency between the bot and the website.

Future cross-component interfaces must document their owners, dependency direction, compatibility expectations, and integration impact.

## Current CI boundary

`.github/workflows/ci.yml` primarily runs bot-focused static checks, tests, formatting, dependency analysis, and repository-wide security or workflow checks. `.github/workflows/website.yml` runs website check, test, and build jobs with path-scoped triggers. Root scripts currently delegate several checks to the bot workspace.

Do not claim that every component already has independent CI. Component-level CI for future components must be defined explicitly and reviewed separately from repository-wide checks. Changing CI behavior is outside a documentation-only task.

## Bot application: message flow

1. `apps/bot/src/main.ts` initializes configuration, Baileys auth state, the persistent store, the socket, and plugin loading.
2. The store binds to Baileys events for persistence; the event engine applies core effects and forwards supported events to plugins.
3. `EventManager` registers the message handler. For `messages.upsert`, `apps/bot/src/handler.ts` wraps messages, filters duplicates and stale events, applies read/moderation behavior, and invokes the matching plugin.
4. Shutdown drains registered work, cleans up plugins and calls, disconnects the socket, and closes the store and auth state.

## Bot application: invariants to preserve

- Register each socket listener deliberately and remove or replace it during reloads; do not accumulate listeners.
- Keep authentication and message-store databases separate and protect both as sensitive data.
- Preserve deleted-message tombstoning and retry-cache cleanup.
- Keep the socket alive across reconnects; do not create a second socket for the same session.
- Serialize plugin reloads and release plugin timers, listeners, processes, and temporary resources in `cleanup`.

## Bot application: plugin contract

A normal plugin default-exports an async function `(m, ctx)`. The handler is invoked with the socket as `this`.

| Property | Purpose |
| --- | --- |
| `command`, `customPrefix` | Command and prefix matching; strings, regexes, and arrays are supported by the handler. |
| `help`, `tags` | Menu listing metadata. |
| `owner`, `group`, `admin`, `botAdmin` | Permission requirements. |
| `disabled` | Skips the plugin when true. |
| `fail` | Optional custom permission-failure handler. |
| `all` | Optional function called for messages before command matching. |
| `events` | Object of event-name to async hook functions; hooks receive `(payload, { sock })`. |
| `init`, `cleanup` | Lifecycle hooks. The loader recognizes a default or named `init`; cleanup releases resources. |

`ctx` includes `sock`, `args`, `text`, `noPrefix`, `usedPrefix`, `command`, `match`, `participants`, `groupMetadata`, `user`, `bot`, `isOwner`, `isRAdmin`, `isAdmin`, `isBotAdmin`, `chatUpdate`, `__dirname`, and `__filename`.

For subcommands, use `subcommandPlugin` from `#lib/subcommand`. See [the plugin guide](../../PLUGINS.md) for examples and owner-only management commands.

## Import aliases

Within `apps/bot/`: `#core/*` maps to `src/lib/core/*`, and `#lib/*` maps to `src/lib/*`.

The website application does not use these aliases; it has its own module structure under `apps/website/src/`. Do not apply bot aliases or conventions to unrelated components.
