# Project Architecture

## Layout

```
src/
  main.js            startup, shutdown, signals, login
  handler.js         command routing and permissions
  config.js          environment and global configuration
  lib/
    core/
      plugins.js     plugin load, reload, cleanup
      socket/        client, options, lifecycle, events, groups, send
      message/       wrap, prototype, quoted, actions, filter, shared
      store/         database, records
    calls.js converter.js downloader.js fetch.js
    owner.js subcommand.js uploader.js
  plugins/<category>/<category>-<name>.js
  database/          session.db and store.db (never committed)
scripts/             CI, release, badge and installer (shell/) scripts
tests/               unit, integration and regression tests
```

Import aliases: `#core/*` is `src/lib/core/*`, `#lib/*` is `src/lib/*`.

## Message Flow

1. Baileys emits an event.
2. The store persists it (`store/database.js`).
3. `socket/events.js` applies core effects, then calls plugin event hooks.
4. For `messages.upsert`, `handler.js` wraps the message, drops duplicates and stale ones, applies read receipts and moderation, then runs the matching plugin.

## Invariants

- Each Baileys listener is registered once. Plugin reloads must not add listeners.
- A command runs at most once per message, including after a restart.
- A deleted message is tombstoned and must never be resent.
- `session.db` and `store.db` stay separate.
- The socket object survives reconnects. Do not create a second one.

## Plugin Contract

A plugin's default export is an async function `(m, ctx)`.

| Property | Purpose |
| --- | --- |
| `command`, `customPrefix` | matching |
| `help`, `tags` | listing |
| `owner`, `group`, `admin`, `botAdmin` | permissions |
| `all` | runs for every message |
| `events` | hooks for Baileys events |
| `init`, `cleanup` | lifecycle. Release timers and listeners in `cleanup` |

`ctx` provides `sock`, `args`, `text`, `usedPrefix`, `command`, `participants`, `groupMetadata`, `isOwner`, `isAdmin` and `isBotAdmin`. For subcommands, use `subcommandPlugin` from `#lib/subcommand.js`.
