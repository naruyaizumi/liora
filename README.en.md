<a id="top"></a>

<p align="center">
  <img src=".github/assets/logo.png" alt="Liora logo" width="88">
</p>

<h1 align="center">Liora</h1>

<p align="center"><strong>Plugin-based WhatsApp automation, engineered as an extensible Node.js ecosystem.</strong></p>

<div align="center">

[![EN](https://img.shields.io/badge/EN-English-555555)](README.en.md)
[![ID](https://img.shields.io/badge/ID-Bahasa%20Indonesia-555555)](README.id.md)

</div>

<img src=".github/assets/readme-hero.svg" alt="Animated Liora message flow from WhatsApp through plugins and SQLite" width="100%">

<div align="center">

[![CI](https://img.shields.io/github/actions/workflow/status/naruyaizumi/liora/ci.yml?label=CI&color=555555&logo=githubactions&logoColor=white)](https://github.com/naruyaizumi/liora/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://img.shields.io/github/actions/workflow/status/naruyaizumi/liora/scorecard.yml?label=OpenSSF%20Scorecard&color=555555&logo=githubactions&logoColor=white)](https://github.com/naruyaizumi/liora/actions/workflows/scorecard.yml)
[![Version](https://img.shields.io/github/v/release/naruyaizumi/liora?include_prereleases&label=Version&color=555555&logo=semanticrelease&logoColor=white)](https://github.com/naruyaizumi/liora/releases)
[![License](https://img.shields.io/github/license/naruyaizumi/liora?label=License&color=555555)](LICENSE)

[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.24.0%20%3C27-555555?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![pnpm](https://img.shields.io/badge/pnpm-12.31.0-555555?logo=pnpm&logoColor=white)](https://pnpm.io)
[![Baileys](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/baileys?label=Baileys&color=555555&logo=whatsapp&logoColor=white)](https://github.com/WhiskeySockets/Baileys)
[![ESM](https://img.shields.io/badge/module-ESM-555555?logo=javascript&logoColor=F7DF1E)](package.json)
[![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-555555?logo=sqlite&logoColor=white)](https://nodejs.org/api/sqlite.html)
[![FFmpeg](https://img.shields.io/badge/FFmpeg-media%20pipeline-555555?logo=ffmpeg&logoColor=white)](https://ffmpeg.org)
[![Vitest](https://img.shields.io/badge/tests-Vitest-555555?logo=vitest&logoColor=white)](https://vitest.dev)

</div>

<div align="center">

[![Quick start](https://img.shields.io/badge/Quick%20start-555555?logo=gnubash&logoColor=white)](#quick-start)
[![Configuration](https://img.shields.io/badge/Configuration-555555)](#configuration)
[![Architecture](https://img.shields.io/badge/Architecture-555555)](#architecture)
[![Dependencies](https://img.shields.io/badge/Dependencies-555555?logo=nodedotjs&logoColor=white)](#dependencies)
[![Activity](https://img.shields.io/badge/Activity-555555?logo=github&logoColor=white)](#activity)
[![Security](https://img.shields.io/badge/Security-555555)](#security)
[![Contributing](https://img.shields.io/badge/Contributing-555555?logo=github&logoColor=white)](#contributing)

</div>

<img src=".github/assets/readme-signal.svg" alt="" width="100%">

## Overview

Liora connects to WhatsApp through Baileys, routes messages and events to plugins, and keeps authentication and message data in separate SQLite databases. Commands are organized by category under `src/plugins/`.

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
node --env-file=.env src/main.js
```

`pnpm start` runs `node src/main.js`; it does **not** load `.env` by itself. Use `node --env-file=.env src/main.js`, export the variables in your environment, or configure a service manager to load the file.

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
    H --> P[Plugins in src/plugins]
    M[Startup and lifecycle] --> B
    M --> A[(SQLite auth state)]
    M --> D[(SQLite message store)]
```

- `src/main.js` initializes configuration, SQLite auth state, the message store, the socket, plugins, and shutdown handling.
- `src/handler.js` parses commands, checks permissions, and invokes plugins.
- `src/lib/core/` contains socket, message, plugin-loading, and store modules.
- `src/lib/` contains media, download, fetch, upload, owner, subcommand, and call helpers.
- `src/database/` is created at runtime for `session.db` and `store.db`; it is not tracked source code.

See [API.md](docs/API.md) for internal utility interfaces and [the agent architecture reference](docs/agents/engineering/architecture.md) for implementation details.

## Automated installer

The repository includes [`install.sh`](install.sh) and modules under [`scripts/shell/`](scripts/shell/). Review them before running the installer. It can install system packages, clone and check out a revision, install dependencies, write `.env`, and create a service and `bot` CLI; some steps may require elevated privileges.

```bash
bash install.sh --help
bash install.sh --pm pnpm
```

The installer supports several package-manager and service-backend options. The committed `pnpm-lock.yaml` is the canonical dependency lockfile for manual and CI installation. See [INSTALLATION.md](docs/INSTALLATION.md#automated-installation) for options and operational responsibilities.

<a id="dependencies"></a>

## Technology stack and dependencies

The badges below read versions from the repository's `package.json`; no API key is required.

**WhatsApp, calls, and core runtime**

[![baileys](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/baileys?label=baileys&color=555555&logo=whatsapp&logoColor=white)](package.json)
[![baileys-voip](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/baileys-voip?label=baileys-voip&color=555555&logo=whatsapp&logoColor=white)](package.json)
[![node-datachannel](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/node-datachannel?label=node-datachannel&color=555555)](package.json)

**Media and content**

[![audio-decode](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/audio-decode?label=audio-decode&color=555555)](package.json)
[![file-type](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/file-type?label=file-type&color=555555)](package.json)
[![link-preview-js](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/link-preview-js?label=link-preview-js&color=555555)](package.json)
[![node-webpmux](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/node-webpmux?label=node-webpmux&color=555555)](package.json)
[![qrcode](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/qrcode?label=qrcode&color=555555)](package.json)
[![sharp](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/sharp?label=sharp&color=555555)](package.json)

**Development and quality**

[![dependency-cruiser](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/dependency-cruiser?label=dependency-cruiser&color=555555)](package.json)
[![eslint](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/eslint?label=eslint&color=555555&logo=eslint&logoColor=white)](package.json)
[![globals](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/globals?label=globals&color=555555)](package.json)
[![gpt-tokenizer](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/gpt-tokenizer?label=gpt-tokenizer&color=555555)](package.json)
[![knip](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/knip?label=knip&color=555555)](package.json)
[![prettier](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/prettier?label=prettier&color=555555&logo=prettier&logoColor=white)](package.json)
[![vitest](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/vitest?label=vitest&color=555555&logo=vitest&logoColor=white)](package.json)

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
    <img src="https://img.shields.io/badge/All%20contributors-GitHub-555555?logo=github&logoColor=white" alt="View all contributors">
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

[![Stars](https://img.shields.io/github/stars/naruyaizumi/liora?label=Stars&color=555555&logo=github&logoColor=white)](https://github.com/naruyaizumi/liora/stargazers)
[![Forks](https://img.shields.io/github/forks/naruyaizumi/liora?label=Forks&color=555555&logo=github&logoColor=white)](https://github.com/naruyaizumi/liora/network/members)
[![Watchers](https://img.shields.io/github/watchers/naruyaizumi/liora?label=Watchers&color=555555&logo=github&logoColor=white)](https://github.com/naruyaizumi/liora/watchers)
[![Issues](https://img.shields.io/github/issues/naruyaizumi/liora?label=Issues&color=555555&logo=github&logoColor=white)](https://github.com/naruyaizumi/liora/issues)
[![Pull requests](https://img.shields.io/github/issues-pr/naruyaizumi/liora?label=PRs&color=555555&logo=github&logoColor=white)](https://github.com/naruyaizumi/liora/pulls)
[![Contributors](https://img.shields.io/github/contributors/naruyaizumi/liora?label=Contributors&color=555555&logo=github&logoColor=white)](https://github.com/naruyaizumi/liora/graphs/contributors)

</div>

<p align="center">
  <a href="https://star-history.com/#naruyaizumi/liora&amp;Date">
    <img src=".github/assets/readme-star-history.svg" alt="GitHub star history chart for naruyaizumi/liora" width="100%">
  </a>
</p>

<p align="center"><sub>Static snapshot generated 2026-12-31 from GitHub stargazers data.</sub></p>

<p align="center">
  <a href="https://star-history.com/#naruyaizumi/liora&amp;Date">
    <img src="https://img.shields.io/badge/Interactive%20chart-Star%20History-555555?logo=github&logoColor=white" alt="Open interactive star chart">
  </a>
</p>

<a id="security"></a>

## Security and operator responsibilities

- Never commit `.env`, `src/database/`, authentication databases, session files, or other secrets.
- Anyone with your authentication data may be able to access the linked WhatsApp session. If it leaks, remove the linked device in WhatsApp and pair again.
- Owner commands grant substantial control over the host. Keep `OWNERS` limited to people you trust.
- Review every plugin before installing it. Plugins are not isolated from the bot process.
- External download and upload services can receive your content and may retain it according to their own policies.
- Report vulnerabilities privately to [liora.bot.official@gmail.com](mailto:liora.bot.official@gmail.com). Do not open a public issue. See [SECURITY.md](.github/SECURITY.md).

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
  <a href="#top"><img src="https://img.shields.io/badge/Back%20to%20top-555555?logo=github&amp;logoColor=white" alt="Back to top"></a>
  <a href="README.en.md"><img src="https://img.shields.io/badge/EN-English-555555" alt="English"></a>
  <a href="README.id.md"><img src="https://img.shields.io/badge/ID-Bahasa%20Indonesia-555555" alt="Bahasa Indonesia"></a>
</p>

<img src=".github/assets/readme-footer.svg" alt="Animated Liora footer" width="100%">
