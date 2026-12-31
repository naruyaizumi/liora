# Project Architecture

## Layout

Liora is a pnpm monorepo. The root holds only workspace configuration, documentation, and repo-wide tooling; each application lives under `apps/`.

```text
apps/
  bot/               WhatsApp bot package (workspace "liora")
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
  website/           Astro documentation site (workspace "@liora/website")
```

Import aliases (within `apps/bot/`): `#core/*` maps to `src/lib/core/*`, and `#lib/*` maps to `src/lib/*`.

## Message flow

1. `apps/bot/src/main.ts` initializes configuration, Baileys auth state, the persistent store, the socket, and plugin loading.
2. The store binds to Baileys events for persistence; the event engine applies core effects and forwards supported events to plugins.
3. `EventManager` registers the message handler. For `messages.upsert`, `apps/bot/src/handler.ts` wraps messages, filters duplicates and stale events, applies read/moderation behavior, and invokes the matching plugin.
4. Shutdown drains registered work, cleans up plugins and calls, disconnects the socket, and closes the store and auth state.

## Invariants to preserve

- Register each socket listener deliberately and remove or replace it during reloads; do not accumulate listeners.
- Keep authentication and message-store databases separate and protect both as sensitive data.
- Preserve deleted-message tombstoning and retry-cache cleanup.
- Keep the socket alive across reconnects; do not create a second socket for the same session.
- Serialize plugin reloads and release plugin timers, listeners, processes, and temporary resources in `cleanup`.

## Plugin contract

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

For subcommands, use `subcommandPlugin` from `#lib/subcommand.ts`. See [the plugin guide](../../PLUGINS.md) for examples and owner-only management commands.
