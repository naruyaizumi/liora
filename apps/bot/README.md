# Liora WhatsApp Bot

The WhatsApp bot is one application within the Liora ecosystem. It is not the definition of Liora. For ecosystem identity and shared engineering principles, see [the root README](../../README.md) and [PROJECT.md](../../PROJECT.md).

## Purpose and responsibility

The bot connects to WhatsApp through the third-party Baileys library, routes messages and events to plugins, and keeps authentication and message data in separate SQLite databases. Commands are organized by category under `src/plugins/`.

The component owns its messaging lifecycle, plugin contract, storage, media helpers, owner permissions, installation scripts, and bot-specific tests. It does not own the website implementation, and the website does not depend on the bot runtime.

## Current technology and dependencies

| Area | Current choice |
| --- | --- |
| Language | TypeScript, ES modules |
| Runtime | Bun `>=1.5.0` for this workspace |
| WhatsApp integration | `baileys` `^7.4.0`; verify the installed version and APIs in `bun.lock` |
| Storage | `bun:sqlite`, with separate authentication and message-store databases |
| Media | FFmpeg, `sharp`, `node-webpmux`, and `file-type` |
| Experimental calls | `baileys-voip` and `node-datachannel`, loaded only when needed |
| Package scripts | Defined in [package.json](package.json) |

These choices are specific to the bot workspace. They are not mandatory for other Liora components.

## Maturity and limitations

The bot is an implemented, maintained application. Its live-account compatibility, external service availability, and production readiness are not guaranteed. The call engine is experimental and disabled by default. Plugins run with the bot process's privileges and are not sandboxed. External download and upload providers have independent availability, privacy, and retention terms.

Automated tests use simulated interactions and temporary databases; they do not establish live-account compatibility. Do not claim live behavior was tested unless it was actually verified.

## Unofficial integration disclaimer

This bot is an unofficial integration. It is not affiliated with, endorsed by, or officially supported by WhatsApp or Meta, and it does not use the official WhatsApp Business Platform API.

Its stability is not guaranteed to be 100%. Compatibility and availability may change because of external platforms, protocol changes, upstream libraries, dependencies, and third-party services. Some functionality may be experimental or unverified. External limitations must be distinguished from defects in Liora's own implementation.

Using unofficial clients and automation may violate WhatsApp's terms and can result in account restrictions or bans. Use an account you control and comply with applicable laws and terms. See [the authoritative disclaimer](../../README.md#disclaimer) and [the security policy](../../.github/SECURITY.md).

## Architecture and interfaces

- `src/main.ts` initializes configuration, SQLite auth state, the message store, the socket, plugins, and shutdown handling.
- `src/handler.ts` parses commands, checks permissions, and invokes plugins.
- `src/lib/core/` contains socket, message, plugin-loading, and store modules.
- `src/lib/` contains media, download, fetch, upload, owner, subcommand, webhook, and call helpers.
- `src/plugins/` contains recursively loaded command plugins.
- `src/database/` is created at runtime for `session.db` and `store.db`; it is not tracked source code.

The internal interfaces are documented in [docs/API.md](../../docs/API.md). The plugin contract is documented in [docs/PLUGINS.md](../../docs/PLUGINS.md). These are implementation details, not a public HTTP API or stable SDK.

## Development commands

Run from the repository root after installing the current workspace dependencies:

```bash
bun install --frozen-lockfile
cp .env.example .env
# Edit .env with your configuration
bun apps/bot/src/main.ts
```

Checks and tests:

```bash
bun run --filter liora check
bun run --filter liora check:types
bun run --filter liora lint
bun run --filter liora test
bun run --filter liora test:unit
bun run --filter liora test:integration
bun run --filter liora test:regression
bun run --filter liora coverage
```

The root scripts currently delegate several checks to this workspace. Use the explicit `--filter liora` commands when you want the bot scope to be clear. See [docs/INSTALLATION.md](../../docs/INSTALLATION.md) for automated installation, configuration, pairing, service operation, and troubleshooting.

## Testing strategy

Tests are organized under `tests/unit`, `tests/integration`, and `tests/regression`. Use temporary directories and databases with stubbed WhatsApp interactions. Label results as simulated or live. Live testing on a real number requires maintainer approval and should use a spare account.

For media changes, run the relevant real FFmpeg test when available and report whether it was executed. For network or upload changes, distinguish simulated tests from tests against third-party services.

## Integration points

- WhatsApp through Baileys socket events and the plugin handler.
- Local authentication and message-store SQLite databases.
- External downloader and uploader providers, which are independent trust boundaries.
- Bot installer and service scripts under `scripts/` and the repository root.

There is no current integration dependency between this component and `apps/website`.

## Contributing

Start with this README, then read the relevant guide:

- Setup and operation: [docs/INSTALLATION.md](../../docs/INSTALLATION.md)
- Plugin development: [docs/PLUGINS.md](../../docs/PLUGINS.md)
- Internal APIs: [docs/API.md](../../docs/API.md)
- Contribution workflow: [.github/CONTRIBUTING.md](../../.github/CONTRIBUTING.md)
- Security: [.github/SECURITY.md](../../.github/SECURITY.md)

Keep changes scoped to the bot or to a documented integration boundary. Run the relevant bot checks, identify any integration impact, and do not require website or unrelated component validation unless a genuine dependency requires it.
