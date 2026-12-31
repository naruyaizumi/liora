<a id="top"></a>

<p align="center">
  <img src=".github/assets/logo.png" alt="Liora logo" width="88">
</p>

<h1 align="center">Liora</h1>

<p align="center"><strong>Plugin-based WhatsApp automation, engineered as an extensible Node.js ecosystem.</strong></p>

<div align="center">

[![EN](.github/assets/badge-lang-en.svg)](README.en.md)
[![ID](.github/assets/badge-lang-id.svg)](README.id.md)

</div>

<img src=".github/assets/readme-hero.svg" alt="Animated Liora message flow from WhatsApp through plugins and SQLite" width="100%">

<div align="center">

[![CI](.github/assets/badge-ci.svg)](https://github.com/naruyaizumi/liora/actions/workflows/ci.yml)
[![OpenSSF Scorecard](.github/assets/badge-scorecard.svg)](https://github.com/naruyaizumi/liora/actions/workflows/scorecard.yml)
[![Version](.github/assets/badge-version.svg)](https://github.com/naruyaizumi/liora/releases)
[![License](.github/assets/badge-license.svg)](LICENSE)

[![Node.js](.github/assets/badge-nodejs.svg)](https://nodejs.org)
[![pnpm](.github/assets/badge-pnpm.svg)](https://pnpm.io)
[![Baileys](.github/assets/badge-baileys.svg)](https://github.com/WhiskeySockets/Baileys)
[![ESM](.github/assets/badge-esm.svg)](package.json)
[![SQLite](.github/assets/badge-sqlite.svg)](https://nodejs.org/api/sqlite.html)
[![FFmpeg](.github/assets/badge-ffmpeg.svg)](https://ffmpeg.org)
[![Vitest](.github/assets/badge-vitest.svg)](https://vitest.dev)

</div>

<div align="center">

[![Quick start](.github/assets/badge-nav-quick-start.svg)](#quick-start)
[![Configuration](.github/assets/badge-nav-configuration.svg)](#configuration)
[![Architecture](.github/assets/badge-nav-architecture.svg)](#architecture)
[![Dependencies](.github/assets/badge-nav-dependencies.svg)](#dependencies)
[![Activity](.github/assets/badge-nav-activity.svg)](#activity)
[![Security](.github/assets/badge-nav-security.svg)](#security)
[![Contributing](.github/assets/badge-nav-contributing.svg)](#contributing)

</div>

<img src=".github/assets/readme-signal.svg" alt="" width="100%">

## Overview

Liora connects to WhatsApp through Baileys, routes messages and events to plugins, and keeps authentication and message data in separate SQLite databases. Commands are organized by category under `apps/bot/src/plugins/`.

The current package is `12.0.0-rc.2`, a release candidate. See [CHANGELOG.md](CHANGELOG.md) for historical release records and [PROJECT.md](PROJECT.md) for the project's engineering direction.

Liora is not an official WhatsApp or Meta product. It uses an unofficial client library rather than the official WhatsApp Business Platform API, so account restrictions remain a risk.

## Capabilities and limitations

The repository includes plugins for:

<table>
  <tr>
    <td align="center">
      <a href="docs/PLUGINS.md"><img src=".github/assets/icon-commands.svg" alt="Commands and menus" width="72" height="72"></a><br>
      <sub>Commands and menus</sub>
    </td>
    <td align="center">
      <a href="docs/PLUGINS.md"><img src=".github/assets/icon-media.svg" alt="Media and downloaders" width="72" height="72"></a><br>
      <sub>Media and downloaders</sub>
    </td>
    <td align="center">
      <a href="docs/PLUGINS.md"><img src=".github/assets/icon-groups.svg" alt="Groups and communities" width="72" height="72"></a><br>
      <sub>Groups and communities</sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="docs/PLUGINS.md"><img src=".github/assets/icon-owner.svg" alt="Owner tools" width="72" height="72"></a><br>
      <sub>Owner tools</sub>
    </td>
    <td align="center">
      <a href="docs/PLUGINS.md"><img src=".github/assets/icon-calls.svg" alt="Experimental calls" width="72" height="72"></a><br>
      <sub>Experimental calls</sub>
    </td>
    <td align="center">
      <a href=".github/SECURITY.md"><img src=".github/assets/icon-security.svg" alt="Security and safety" width="72" height="72"></a><br>
      <sub>Security and safety</sub>
    </td>
  </tr>
</table>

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
| Node.js | `>=22.24.0 <27`, as declared in [`package.json`](package.json) |
| pnpm | `12.31.0`, as declared by `packageManager` in `package.json` |
| Git | Required to clone or update the repository |
| FFmpeg | Required for media conversion features |
| Native build tools | May be required by dependencies with native binaries |
| WhatsApp account | Required for live use; use an account you control |

CI defines a Node.js 22, 24, and 26 test matrix on Ubuntu. That matrix is evidence of the configured checks, not a compatibility guarantee for every Node.js release or operating system. See [INSTALLATION.md](docs/INSTALLATION.md#requirements) for platform and dependency notes.

<a id="quick-start"></a>

## Quick start

```bash
git clone https://github.com/naruyaizumi/liora.git
cd liora
pnpm install --frozen-lockfile
cp .env.example .env
```

Edit `.env` before starting. At minimum, review `OWNERS`, `PAIRING_NUMBER`, and `PAIRING_CODE`; replace the example pairing code with your own value.

```bash
node --env-file=.env apps/bot/src/main.ts
```

`pnpm start` runs `node apps/bot/src/main.ts`; it does **not** load `.env` by itself. Use `node --env-file=.env apps/bot/src/main.ts`, export the variables in your environment, or configure a service manager to load the file.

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
bash install.sh --pm pnpm
```

The installer supports several package-manager and service-backend options. The committed `pnpm-lock.yaml` is the canonical dependency lockfile for manual and CI installation. See [INSTALLATION.md](docs/INSTALLATION.md#automated-installation) for options and operational responsibilities.

<a id="dependencies"></a>

## Technology stack and dependencies

The badges below read versions from the repository's `package.json`; no API key is required.

**WhatsApp, calls, and core runtime**

[![baileys](.github/assets/badge-dep-baileys.svg)](package.json)
[![baileys-voip](.github/assets/badge-dep-baileys-voip.svg)](package.json)
[![node-datachannel](.github/assets/badge-dep-node-datachannel.svg)](package.json)

**Media and content**

[![audio-decode](.github/assets/badge-dep-audio-decode.svg)](package.json)
[![file-type](.github/assets/badge-dep-file-type.svg)](package.json)
[![link-preview-js](.github/assets/badge-dep-link-preview-js.svg)](package.json)
[![node-webpmux](.github/assets/badge-dep-node-webpmux.svg)](package.json)
[![qrcode](.github/assets/badge-dep-qrcode.svg)](package.json)
[![sharp](.github/assets/badge-dep-sharp.svg)](package.json)

**Development and quality**

[![dependency-cruiser](.github/assets/badge-dep-dependency-cruiser.svg)](package.json)
[![eslint](.github/assets/badge-dep-eslint.svg)](package.json)
[![globals](.github/assets/badge-dep-globals.svg)](package.json)
[![gpt-tokenizer](.github/assets/badge-dep-gpt-tokenizer.svg)](package.json)
[![knip](.github/assets/badge-dep-knip.svg)](package.json)
[![prettier](.github/assets/badge-dep-prettier.svg)](package.json)
[![vitest](.github/assets/badge-dep-vitest.svg)](package.json)

## Development

```bash
pnpm check
pnpm lint
pnpm test
```

Tests are organized under `tests/unit`, `tests/integration`, and `tests/regression`. See [CONTRIBUTING.md](.github/CONTRIBUTING.md) for the contribution workflow and the checks appropriate to your change.

## Compatibility

| Component | Current evidence |
| --- | --- |
| Node.js | `>=22.24.0 <27` in `package.json`; CI matrix includes 22, 24, and 26 |
| Module system | ESM (`"type": "module"`) |
| Package manager | pnpm 12.31.0 with `pnpm-lock.yaml` |
| Baileys | `^7.3.1` in `package.json`; verify the installed version in the lockfile |
| Storage | `node:sqlite`; separate auth and message-store databases |
| Package version | `12.0.0-rc.2` (release candidate) |

Behavior can change between versions. Review release notes and test your configuration before upgrading.

<a id="contributors"></a>

## Contributors

<img src=".github/assets/readme-signal.svg" alt="" width="100%">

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
    <img src=".github/assets/badge-all-contributors.svg" alt="View all contributors">
  </a>
</p>

<a id="activity"></a>

## Project activity

<p align="center">
  <a href="https://github.com/naruyaizumi/liora/issues">
    <img src=".github/assets/icon-chat.svg" alt="GitHub issues and community" width="64" height="64">
  </a>
</p>

<div align="center">

[![Stars](.github/assets/badge-stars.svg)](https://github.com/naruyaizumi/liora/stargazers)
[![Forks](.github/assets/badge-forks.svg)](https://github.com/naruyaizumi/liora/network/members)
[![Watchers](.github/assets/badge-watchers.svg)](https://github.com/naruyaizumi/liora/watchers)
[![Issues](.github/assets/badge-issues.svg)](https://github.com/naruyaizumi/liora/issues)
[![Pull requests](.github/assets/badge-prs.svg)](https://github.com/naruyaizumi/liora/pulls)
[![Contributors](.github/assets/badge-contributors.svg)](https://github.com/naruyaizumi/liora/graphs/contributors)

</div>

<p align="center">
  <a href="https://star-history.com/#naruyaizumi/liora&amp;Date">
    <img src=".github/assets/readme-star-history.svg" alt="GitHub star history chart for naruyaizumi/liora" width="100%">
  </a>
</p>

<p align="center"><sub>Static snapshot generated 2026-12-31 from GitHub stargazers data.</sub></p>

<p align="center">
  <a href="https://star-history.com/#naruyaizumi/liora&amp;Date">
    <img src=".github/assets/badge-star-history.svg" alt="Open interactive star chart">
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
| Startup fails after an update | Check the Node.js version, reinstall with `pnpm install --frozen-lockfile`, and review release notes. |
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
  <a href="#top"><img src=".github/assets/badge-back-to-top.svg" alt="Back to top"></a>
  <a href="README.en.md"><img src=".github/assets/badge-lang-en.svg" alt="English"></a>
  <a href="README.id.md"><img src=".github/assets/badge-lang-id.svg" alt="Bahasa Indonesia"></a>
</p>

<img src=".github/assets/readme-footer.svg" alt="Animated Liora footer" width="100%">
