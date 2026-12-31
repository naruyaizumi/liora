<a id="top"></a>

<p align="center">
  <img src=".github/assets/logo.png" alt="Liora logo" width="88">
</p>

<h1 align="center">Liora</h1>

<p align="center"><strong>Plugin-based WhatsApp automation, engineered as an extensible Bun ecosystem.</strong></p>

<div align="center">

[![EN](https://flagcdn.com/w40/gb.png)](README.en.md)
[![ID](https://flagcdn.com/w40/id.png)](README.id.md)

</div>


<div align="center">

[![CI](https://img.shields.io/github/actions/workflow/status/naruyaizumi/liora/ci.yml?label=CI)](https://github.com/naruyaizumi/liora/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://img.shields.io/github/actions/workflow/status/naruyaizumi/liora/scorecard.yml?label=OpenSSF%20Scorecard)](https://github.com/naruyaizumi/liora/actions/workflows/scorecard.yml)
[![Version](https://img.shields.io/github/v/release/naruyaizumi/liora)](https://github.com/naruyaizumi/liora/releases)
[![License](https://img.shields.io/github/license/naruyaizumi/liora)](LICENSE)

[![Bun](https://img.shields.io/badge/Bun-1.5.0-000000?logo=bun&logoColor=white)](https://bun.sh)
[![Baileys](https://img.shields.io/badge/Baileys-7.3.1-4A90D9)](https://github.com/WhiskeySockets/Baileys)
[![ESM](https://img.shields.io/badge/ESM-only-2E7D32)](package.json)
[![SQLite](https://img.shields.io/badge/SQLite-bun:sqlite-003B57)](https://bun.com/docs/runtime/sqlite)
[![FFmpeg](https://img.shields.io/badge/FFmpeg-007808?logo=ffmpeg)](https://ffmpeg.org)
[![bun:test](https://img.shields.io/badge/tests-bun:test-000000?logo=bun&logoColor=white)](https://bun.com/docs/cli/test)

</div>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#dependencies">Dependencies</a> ·
  <a href="#activity">Activity</a> ·
  <a href="#security">Security</a> ·
  <a href="#contributing">Contributing</a>
</p>


## Overview

Liora connects to WhatsApp through Baileys, routes messages and events to plugins, and keeps authentication and message data in separate SQLite databases. Commands are organized by category under `apps/bot/src/plugins/`.

The current package is `12.0.0-rc.2`, a release candidate. See [CHANGELOG.md](CHANGELOG.md) for historical release records and [PROJECT.md](PROJECT.md) for the project's engineering direction.

Liora is not an official WhatsApp or Meta product. It uses an unofficial client library rather than the official WhatsApp Business Platform API, so account restrictions remain a risk.

## Capabilities and limitations

The repository includes plugins for:

- [Commands and menus](docs/PLUGINS.md)
- [Media and downloaders](docs/PLUGINS.md)
- [Groups and communities](docs/PLUGINS.md)
- [Owner tools](docs/PLUGINS.md)
- [Experimental calls](docs/PLUGINS.md)
- [Security and safety](.github/SECURITY.md)

<details>
<summary><strong>Capability details</strong></summary>

- Information and command menus.
- Supported third-party downloaders and media conversion.
- Stickers and other media tools.
- Group and community administration.
- Owner-only file, evaluation, shell, chat, story, and call tools.
- An experimental voice/video call engine, disabled by default.

</details>

Important boundaries:

- Plugins run with the bot process's privileges. They are not sandboxed.
- Owner evaluation, shell, and file commands can access or change data on the host.
- Downloader and upload features depend on third-party services and their availability, response formats, and retention policies.
- Automated tests use simulated WhatsApp interactions and temporary databases. They do not establish live-account compatibility or production readiness.
- You are responsible for reviewing plugins, protecting credentials and databases, configuring the service, and verifying your deployment.

## Requirements

| Component | Requirement |
| --- | --- |
| Bun | `>=1.5.0`, as declared by `engines` and `packageManager` in [`package.json`](package.json) |
| Git | Required to clone or update the repository |
| FFmpeg | Required for media conversion features |
| Native build tools | May be required by dependencies with native binaries |
| WhatsApp account | Required for live use; use an account you control |

CI runs a Bun 1.5.0 test job on Ubuntu. That job is evidence of the configured checks, not a compatibility guarantee for every Bun release or operating system. See [INSTALLATION.md](docs/INSTALLATION.md#requirements) for platform and dependency notes.

<a id="quick-start"></a>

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

<a id="configuration"></a>

## Configuration

Liora reads environment variables; it does not automatically open `.env`. The complete template and comments are in [`.env.example`](.env.example), with deployment details in [INSTALLATION.md](docs/INSTALLATION.md#configuration).

<details>
<summary><strong>Environment variable reference</strong></summary>

| Variable | Actual behavior |
| --- | --- |
| `OWNERS` | JSON array, comma-separated values, or one value. Phone numbers should include the country code; WhatsApp JIDs are also normalized. Empty disables owner commands. |
| `PAIRING_NUMBER` | Phone number in international format without `+` or spaces, used for pairing when applicable. |
| `PAIRING_CODE` | Exactly 8 letters or digits. Empty or invalid values cause a random code to be generated. |
| `SELF` | `true` restricts command use to owners; `false` allows other users while owner/admin checks remain enforced. |
| `LOG_LEVEL` | Application log level: `fatal`, `error`, `warn`, `info`, `debug`, `trace`, or `silent`. |
| `LOG_PRETTY` | `true` for human-readable logs; `false` for JSON-style output. |
| `BAILEYS_LOG_LEVEL` | Baileys library log level; defaults to `silent`. |
| `CALLS_ENABLED` | `true` loads the experimental call engine at startup. Default is `false`. |
| `CALL_INCOMING` | `ignore`, `reject`, `owner`, or `accept`; call handling is experimental. |

`LOG_COLORIZE`, `LOG_TIME_FORMAT`, and `LOG_IGNORE` are present in the example file but are not read by the current implementation. They have no effect.

</details>

## Usage

Start Liora as shown above, link the device, and send a command using the default prefixes `.`, `!`, or `/`:

```text
.menu
.help
.ping
```

The available commands depend on the installed plugins and configuration. See [PLUGINS.md](docs/PLUGINS.md) for the plugin contract, examples, permissions, reload behavior, and owner-only file management.

<a id="architecture"></a>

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

## Automated installer

The repository includes [`install.sh`](install.sh) and modules under [`apps/bot/scripts/shell/`](apps/bot/scripts/shell/). Review them before running the installer. It can install system packages, clone and check out a revision, install dependencies, write `.env`, and create a service and `bot` CLI; some steps may require elevated privileges.

```bash
bash install.sh --help
bash install.sh --pm bun
```

The installer supports several package-manager and service-backend options. The committed `bun.lock` is the canonical dependency lockfile for manual and CI installation. See [INSTALLATION.md](docs/INSTALLATION.md#automated-installation) for options and operational responsibilities.

<a id="dependencies"></a>

## Technology stack and dependencies

Badge versions are read from the npm registry; no API key is required.

**WhatsApp, calls, and core runtime**

[![baileys](https://img.shields.io/npm/v/baileys)](package.json)
[![baileys-voip](https://img.shields.io/npm/v/baileys-voip)](package.json)
[![node-datachannel](https://img.shields.io/npm/v/node-datachannel)](package.json)

**Media and content**

[![audio-decode](https://img.shields.io/npm/v/audio-decode)](package.json)
[![file-type](https://img.shields.io/npm/v/file-type)](package.json)
[![link-preview-js](https://img.shields.io/npm/v/link-preview-js)](package.json)
[![node-webpmux](https://img.shields.io/npm/v/node-webpmux)](package.json)
[![qrcode](https://img.shields.io/npm/v/qrcode)](package.json)
[![sharp](https://img.shields.io/npm/v/sharp)](package.json)

**Development and quality**

[![dependency-cruiser](https://img.shields.io/npm/v/dependency-cruiser)](package.json)
[![eslint](https://img.shields.io/npm/v/eslint)](package.json)
[![globals](https://img.shields.io/npm/v/globals)](package.json)
[![gpt-tokenizer](https://img.shields.io/npm/v/gpt-tokenizer)](package.json)
[![knip](https://img.shields.io/npm/v/knip)](package.json)
[![prettier](https://img.shields.io/npm/v/prettier)](package.json)

## Development

```bash
bun run check
bun run lint
bun run test
```

Tests are organized under `tests/unit`, `tests/integration`, and `tests/regression`. See [CONTRIBUTING.md](.github/CONTRIBUTING.md) for the contribution workflow and the checks appropriate to your change.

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

<a id="contributors"></a>

## Contributors


<p align="center">
  <a href="https://github.com/naruyaizumi"><img src="https://github.com/naruyaizumi.png?size=96" alt="naruyaizumi" width="64" height="64"></a>
  <a href="https://github.com/liora-bot"><img src="https://github.com/liora-bot.png?size=96" alt="liora-bot" width="64" height="64"></a>
  <a href="https://github.com/shadow23734"><img src="https://github.com/shadow23734.png?size=96" alt="shadow23734" width="64" height="64"></a>
  <a href="https://github.com/dennyatahu"><img src="https://github.com/dennyatahu.png?size=96" alt="dennyatahu" width="64" height="64"></a>
  <a href="https://github.com/mistral-vibe"><img src="https://github.com/mistral-vibe.png?size=96" alt="mistral-vibe" width="64" height="64"></a>
  <a href="https://github.com/Terror-Machine"><img src="https://github.com/Terror-Machine.png?size=96" alt="Terror-Machine" width="64" height="64"></a>
  <a href="https://github.com/hdiiofficial"><img src="https://github.com/hdiiofficial.png?size=96" alt="hdiiofficial" width="64" height="64"></a>
</p>

<p align="center">
  <a href="https://github.com/naruyaizumi/liora/graphs/contributors">
    <img src="https://contrib.rocks/image?repo=naruyaizumi/liora" alt="View all contributors">
  </a>
</p>

<a id="activity"></a>

## Project activity

<p align="center">
  <a href="https://github.com/naruyaizumi/liora/issues">GitHub issues and community</a>
</p>

<div align="center">

[![Stars](https://img.shields.io/github/stars/naruyaizumi/liora)](https://github.com/naruyaizumi/liora/stargazers)
[![Forks](https://img.shields.io/github/forks/naruyaizumi/liora)](https://github.com/naruyaizumi/liora/network/members)
[![Watchers](https://img.shields.io/github/watchers/naruyaizumi/liora)](https://github.com/naruyaizumi/liora/watchers)
[![Issues](https://img.shields.io/github/issues/naruyaizumi/liora)](https://github.com/naruyaizumi/liora/issues)
[![Pull requests](https://img.shields.io/github/issues-pr/naruyaizumi/liora)](https://github.com/naruyaizumi/liora/pulls)
[![Contributors](https://img.shields.io/github/contributors/naruyaizumi/liora)](https://github.com/naruyaizumi/liora/graphs/contributors)

</div>

<p align="center">
  <a href="https://star-history.com/#naruyaizumi/liora&amp;Date">
    <img src="https://api.star-history.com/svg?repos=naruyaizumi/liora&type=Date" alt="GitHub star history chart for naruyaizumi/liora" width="100%">
  </a>
</p>

<a id="security"></a>

## Security and operator responsibilities

- Never commit `.env`, `apps/bot/src/database/`, authentication databases, session files, or other secrets.
- Anyone with your authentication data may be able to access the linked WhatsApp session. If it leaks, remove the linked device in WhatsApp and pair again.
- Owner commands grant substantial control over the host. Keep `OWNERS` limited to people you trust.
- Review every plugin before installing it. Plugins are not isolated from the bot process.
- External download and upload services can receive your content and may retain it according to their own policies.
- Report vulnerabilities privately to [sexystyle088@gmail.com](mailto:sexystyle088@gmail.com). Do not open a public issue. See [SECURITY.md](.github/SECURITY.md).

<a id="troubleshooting"></a>

## Troubleshooting

<details>
<summary><strong>Common problems and checks</strong></summary>

| Problem | What to check |
| --- | --- |
| Configuration changes have no effect | Confirm the process loads `.env` or receives the variables from its service/environment. |
| No pairing code appears | Check for an existing session and the configured browser/pairing method; review startup logs. |
| Pairing fails | Confirm the phone-number format and request a new code through the displayed linking method. |
| Media commands fail | Confirm `ffmpeg -version` works for the user running Liora. |
| Startup fails after an update | Check the Bun version, reinstall with `bun install --frozen-lockfile`, and review release notes. |
| Database is locked | Stop duplicate Liora instances using the same database; do not remove SQLite files while running. |
| More diagnostic output is needed | Set `LOG_LEVEL=debug` or `BAILEYS_LOG_LEVEL=debug`, then remove private data before sharing logs. |

</details>

<a id="contributing"></a>

## Contributing and project documents

Read [CONTRIBUTING.md](.github/CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](.github/CODE_OF_CONDUCT.md) before contributing. The [documentation index](docs/README.md) explains ownership and navigation.

For AI-assisted development, start with [AGENTS.md](AGENTS.md); the public engineering charter is [PROJECT.md](PROJECT.md).

## License

Licensed under the [Apache License 2.0](LICENSE). Keep the applicable copyright and license notices when redistributing.

## Disclaimer

Liora is an independent project. It is not affiliated with, endorsed by, or sponsored by WhatsApp or Meta, and it does not use the official WhatsApp Business Platform API. WhatsApp and related marks belong to their respective owners.

Using unofficial clients and automation may violate WhatsApp's terms and can result in account restrictions or bans. You are responsible for how you use this software, including compliance with the [WhatsApp Terms of Service](https://www.whatsapp.com/legal/terms-of-service) and applicable laws. Do not use it for spam, harassment, surveillance, or unsolicited bulk messaging.

The software is provided "as is", without warranty, as described in the license.

<p align="center">
  <a href="#top">Back to top</a>
  <a href="README.en.md"><img src="https://flagcdn.com/w40/gb.png" alt="English"></a>
  <a href="README.id.md"><img src="https://flagcdn.com/w40/id.png" alt="Bahasa Indonesia"></a>
</p>

