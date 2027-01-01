<p align="center">
  <img src=".github/assets/banner.png" alt="Liora — plugin-based WhatsApp automation framework" width="100%">
</p>

# Liora

Open-source, plugin-based WhatsApp automation framework built with **TypeScript**, **Bun**, and [Baileys](https://github.com/WhiskeySockets/Baileys).

*Where Automation Evolves.*

<p align="center">

[![CI](https://img.shields.io/github/actions/workflow/status/naruyaizumi/liora/ci.yml?label=CI&labelColor=1C1C1E&color=555555&style=flat-square)](https://github.com/naruyaizumi/liora/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/naruyaizumi/liora?label=License&labelColor=1C1C1E&color=555555&style=flat-square)](LICENSE)
[![Bun](https://img.shields.io/badge/Bun-1.5.0-555555?labelColor=1C1C1E&style=flat-square)](https://bun.sh)
[![Baileys](https://img.shields.io/badge/Baileys-%5E7.3.1-555555?labelColor=1C1C1E&style=flat-square)](https://github.com/WhiskeySockets/Baileys)
[![SQLite](https://img.shields.io/badge/SQLite-bun:sqlite-555555?labelColor=1C1C1E&style=flat-square)](https://bun.com/docs/runtime/sqlite)
[![FFmpeg](https://img.shields.io/badge/FFmpeg-required-555555?labelColor=1C1C1E&style=flat-square)](https://ffmpeg.org)

</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#development">Development</a> ·
  <a href="#contributing">Contributing</a>
</p>

## Overview

Liora connects to WhatsApp through Baileys, routes messages and events to plugins, and keeps authentication and message data in separate SQLite databases. Commands are organized by category under `apps/bot/src/plugins/`.

The current package is `12.0.0-rc.2`, a release candidate. See [CHANGELOG.md](CHANGELOG.md) for historical release records and [PROJECT.md](PROJECT.md) for the project's engineering direction.

Liora is an independent, unofficial client project — not a WhatsApp or Meta product. See [Disclaimer](#disclaimer).

## Features

- Commands and menus.
- Media and downloaders, with FFmpeg-based conversion.
- Groups and communities.
- Owner-only tools: file management, evaluation, shell, chat, story, and call tools.
- Experimental voice/video call engine, disabled by default.

Plugins run with the bot process's privileges and are **not sandboxed** — see [Security](#security).

## Requirements

| Component | Requirement |
| --- | --- |
| Bun | `>=1.5.0`, as declared by `engines` and `packageManager` in [`package.json`](package.json) |
| Git | Required to clone or update the repository |
| FFmpeg | Required for media conversion features |
| Native build tools | May be required by dependencies with native binaries |
| WhatsApp account | Required for live use; use an account you control |

## Quick start

```bash
git clone https://github.com/naruyaizumi/liora.git
cd liora
bun install --frozen-lockfile
cp .env.example .env
```

Edit `.env` before starting. At minimum, review `OWNERS`, `PAIRING_NUMBER`, and `PAIRING_CODE`; replace the example pairing code with your own value.

```bash
bun apps/bot/src/main.ts
```

Run this from the repository root — Bun loads `.env` from the working directory automatically. Alternatively, export the variables in your environment or configure a service manager to load the file.

On first connection, Liora displays a QR code or pairing code depending on the session and browser configuration. Open WhatsApp, go to **Linked devices**, and follow the displayed linking method. An existing session is reused; do not delete the authentication database unless you intentionally want to pair again.

## Automated installer

The repository includes [`install.sh`](install.sh) and modules under [`apps/bot/scripts/shell/`](apps/bot/scripts/shell/). Review them before running the installer. It can install system packages, clone and check out a revision, install dependencies, write `.env`, and create a service and `bot` CLI; some steps may require elevated privileges.

```bash
# Remote one-liner
curl -fsSL https://raw.githubusercontent.com/naruyaizumi/liora/main/install.sh | bash
```

Or clone the repository and run it locally:

```bash
bash install.sh --help
bash install.sh --pm bun
```

The installer supports `--pm`, `--dir`, `--version`, `--backend`, `--tz`, and `--skip-deps`. The committed `bun.lock` is the canonical dependency lockfile for manual and CI installation. See [INSTALLATION.md](docs/INSTALLATION.md#automated-installation) for options and operational responsibilities.

## Configuration

When started from the repository root, Bun loads `.env` from the working directory automatically. Alternatively, export the variables in your environment or configure a service manager to load the file. The complete template with comments is in [`.env.example`](.env.example); deployment details are in [INSTALLATION.md](docs/INSTALLATION.md#configuration).

| Variable | Actual behavior |
| --- | --- |
| `OWNERS` | JSON array, comma-separated values, or one value. Phone numbers should include the country code; WhatsApp JIDs are also normalized. Empty disables owner commands. |
| `PAIRING_NUMBER` | Phone number in international format without `+` or spaces, used for pairing when applicable. |
| `PAIRING_CODE` | Exactly 8 letters or digits. Empty or invalid values cause a random code to be generated. |
| `SELF` | `true` restricts command use to owners; `false` allows other users while owner/admin checks remain enforced. |
| `LOG_LEVEL` | Application log level: `fatal`, `error`, `warn`, `info`, `debug`, `trace`, or `silent`. |
| `CALLS_ENABLED` | `true` loads the experimental call engine at startup. Default is `false`. |
| `CALL_INCOMING` | `ignore`, `reject`, `owner`, or `accept`; call handling is experimental. |

`LOG_COLORIZE`, `LOG_TIME_FORMAT`, and `LOG_IGNORE` are present in the example file but are not read by the current implementation. They have no effect.

## Usage

Start Liora as shown above, link the device, and send a command using one of the default prefixes `.`, `!`, or `/`:

```text
.menu
.help
.ping
```

The available commands depend on the installed plugins and configuration. See [PLUGINS.md](docs/PLUGINS.md) for the plugin contract, examples, permissions, reload behavior, and owner-only file management.

## Architecture

```mermaid
flowchart LR
    WA[WhatsApp] <--> B[Baileys socket]
    B --> H[Message handler]
    H --> P[Plugins in apps/bot/src/plugins]
    M[Startup and lifecycle] --> B
    M --> A[(SQLite auth state)]
    M --> D[(SQLite message store)]
```

- `apps/bot/src/main.ts` initializes configuration, SQLite auth state, the message store, the socket, plugins, and shutdown handling.
- `apps/bot/src/handler.ts` parses commands, checks permissions, and invokes plugins.
- `apps/bot/src/lib/core/` contains socket, message, plugin-loading, and store modules.
- `apps/bot/src/lib/` contains media, download, fetch, upload, owner, subcommand, and call helpers.
- `apps/bot/src/database/` is created at runtime for `session.db` and `store.db`; it is not tracked source code.

See [API.md](docs/API.md) for internal utility interfaces and [the agent architecture reference](docs/agents/engineering/architecture.md) for implementation details.

## Development

```bash
bun run check
bun run lint
bun run test
```

Tests are organized under `apps/bot/tests/unit`, `apps/bot/tests/integration`, and `apps/bot/tests/regression`. See [CONTRIBUTING.md](.github/CONTRIBUTING.md) for the contribution workflow and the checks appropriate to your change.

## Compatibility

| Component | Current evidence |
| --- | --- |
| Bun | `>=1.5.0` in `package.json`; CI runs on Bun 1.5.0 |
| Module system | ESM (`"type": "module"`) |
| Package manager | bun 1.5.0 with `bun.lock` |
| Baileys | `^7.3.1` in `package.json`; verify the installed version in the lockfile |
| Storage | `bun:sqlite`; separate auth and message-store databases |
| Package version | `12.0.0-rc.2` (release candidate) |

Behavior can change between versions. Review release notes and test your configuration before upgrading.

## Contributors

Liora is developed in the open by its contributors. The grid below updates automatically from GitHub.

<p align="center">
  <a href="https://github.com/naruyaizumi/liora/graphs/contributors">
    <img src="https://contrib.rocks/image?repo=naruyaizumi/liora&columns=5" alt="Liora contributors, linking to their GitHub profiles" width="336">
  </a>
</p>

## Project activity

<p align="center">

[![Stars](https://img.shields.io/github/stars/naruyaizumi/liora?label=Stars&labelColor=1C1C1E&color=555555&style=flat-square)](https://github.com/naruyaizumi/liora/stargazers)
[![Forks](https://img.shields.io/github/forks/naruyaizumi/liora?label=Forks&labelColor=1C1C1E&color=555555&style=flat-square)](https://github.com/naruyaizumi/liora/forks)
[![Watchers](https://img.shields.io/github/watchers/naruyaizumi/liora?label=Watchers&labelColor=1C1C1E&color=555555&style=flat-square)](https://github.com/naruyaizumi/liora/watchers)

</p>

<p align="center">
  <a href="https://star-history.com/#naruyaizumi/liora&amp;Date">
    <img src="https://api.star-history.com/svg?repos=naruyaizumi/liora&type=Date" alt="GitHub star history chart for naruyaizumi/liora" width="100%">
  </a>
</p>

## Security

- Never commit `.env`, `apps/bot/src/database/`, authentication databases, session files, or other secrets.
- Anyone with your authentication data may be able to access the linked WhatsApp session. If it leaks, remove the linked device in WhatsApp and pair again.
- Owner commands grant substantial control over the host. Keep `OWNERS` limited to people you trust.
- Review every plugin before installing it. Plugins are not isolated from the bot process.
- External download and upload services can receive your content and may retain it according to their own policies.
- Automated tests use simulated WhatsApp interactions and temporary databases; they do not establish live-account compatibility.
- Report vulnerabilities privately to [sexystyle088@gmail.com](mailto:sexystyle088@gmail.com). Do not open a public issue. See [SECURITY.md](.github/SECURITY.md).

## Troubleshooting

| Problem | What to check |
| --- | --- |
| Configuration changes have no effect | Confirm the process loads `.env` or receives the variables from its service/environment. |
| No pairing code appears | Check for an existing session and the configured browser/pairing method; review startup logs. |
| Pairing fails | Confirm the phone-number format and request a new code through the displayed linking method. |
| Media commands fail | Confirm `ffmpeg -version` works for the user running Liora. |
| Startup fails after an update | Check the Bun version, reinstall with `bun install --frozen-lockfile`, and review release notes. |
| Database is locked | Stop duplicate Liora instances using the same database; do not remove SQLite files while running. |
| More diagnostic output is needed | Set `LOG_LEVEL=debug` or `BAILEYS_LOG_LEVEL=debug`, then remove private data before sharing logs. |

## Contributing

Read [CONTRIBUTING.md](.github/CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](.github/CODE_OF_CONDUCT.md) before contributing. The [documentation index](docs/README.md) explains ownership and navigation.

For AI-assisted development, start with [AGENTS.md](AGENTS.md); the public engineering charter is [PROJECT.md](PROJECT.md).

Questions and bug reports: [GitHub issues](https://github.com/naruyaizumi/liora/issues).

## License

Licensed under the [Apache License 2.0](LICENSE). Keep the applicable copyright and license notices when redistributing.

## Disclaimer

Liora is an independent project. It is not affiliated with, endorsed by, or sponsored by WhatsApp or Meta, and it does not use the official WhatsApp Business Platform API. WhatsApp and related marks belong to their respective owners.

Using unofficial clients and automation may violate WhatsApp's terms and can result in account restrictions or bans. You are responsible for how you use this software, including compliance with the [WhatsApp Terms of Service](https://www.whatsapp.com/legal/terms-of-service) and applicable laws. Do not use it for spam, harassment, surveillance, or unsolicited bulk messaging.

The software is provided "as is", without warranty, as described in the license.
