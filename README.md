<p align="center">
  <img src=".github/assets/logo.png" alt="Liora logo" width="96">
</p>

<h1 align="center">Liora</h1>

<p align="center">
  <img src="https://readme-typing-svg.demolab.com/?lines=WhatsApp+Automation+Framework;Plugin-based+and+Extensible;Built+with+Baileys&font=Fira+Code&size=22&color=555555&center=v&width=600&height=90" alt="Animated Liora taglines">
</p>

<div align="center">

[![CI](https://img.shields.io/github/actions/workflow/status/naruyaizumi/liora/ci.yml?label=CI&color=555555&logo=githubactions&logoColor=white)](https://github.com/naruyaizumi/liora/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/naruyaizumi/liora?include_prereleases&label=Version&color=555555&logo=semanticrelease&logoColor=white)](https://github.com/naruyaizumi/liora/releases)
[![License](https://img.shields.io/github/license/naruyaizumi/liora?label=License&color=555555&logo=opensourceinitiative&logoColor=white)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.24.0%20%3C27-555555?logo=nodedotjs&logoColor=white)](docs/INSTALLATION.md#requirements)
[![Baileys](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/baileys?label=Baileys&color=555555&logo=whatsapp&logoColor=white)](package.json)
[![ESM](https://img.shields.io/badge/module-ESM-555555?logo=javascript&logoColor=F7DF1E)](package.json)
[![pnpm](https://img.shields.io/badge/pnpm-12.31.0-555555?logo=pnpm&logoColor=white)](https://pnpm.io)

[![Stars](https://img.shields.io/github/stars/naruyaizumi/liora?label=Stars&color=555555&logo=github&logoColor=white)](https://github.com/naruyaizumi/liora/stargazers)
[![Forks](https://img.shields.io/github/forks/naruyaizumi/liora?label=Forks&color=555555&logo=github&logoColor=white)](https://github.com/naruyaizumi/liora/network/members)
[![Issues](https://img.shields.io/github/issues/naruyaizumi/liora?label=Issues&color=555555&logo=github&logoColor=white)](https://github.com/naruyaizumi/liora/issues)
[![Pull requests](https://img.shields.io/github/issues-pr/naruyaizumi/liora?label=PRs&color=555555&logo=github&logoColor=white)](https://github.com/naruyaizumi/liora/pulls)

[Documentation](docs/README.md) · [Installation](docs/INSTALLATION.md) · [Plugins](docs/PLUGINS.md) · [Internal APIs](docs/API.md) · [Contributing](.github/CONTRIBUTING.md) · [Security](.github/SECURITY.md)

</div>

---

## Overview

Liora connects to WhatsApp through Baileys, routes messages and events to plugins, and keeps authentication and message data in separate SQLite databases. Commands are organized by category under `src/plugins/`.

The current package is `12.0.0-rc.2`, a release candidate. See [CHANGELOG.md](CHANGELOG.md) for historical release records and [PROJECT.md](PROJECT.md) for the project's engineering direction.

Liora is not an official WhatsApp or Meta product. It uses an unofficial client library rather than the official WhatsApp Business Platform API, so account restrictions remain a risk.

---

## Capabilities and limitations

The repository includes plugins for:

- Information and command menus.
- Supported third-party downloaders and media conversion.
- Stickers and other media tools.
- Group and community administration.
- Owner-only file, evaluation, shell, chat, story, and call tools.
- An experimental voice/video call engine, disabled by default.

Important boundaries:

- Plugins run with the bot process's privileges. They are not sandboxed.
- Owner evaluation, shell, and file commands can access or change data on the host.
- Downloader and upload features depend on third-party services and their availability, response formats, and retention policies.
- Automated tests use simulated WhatsApp interactions and temporary databases. They do not establish live-account compatibility or production readiness.
- You are responsible for reviewing plugins, protecting credentials and databases, configuring the service, and verifying your deployment.

---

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

---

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

---

## Configuration

Liora reads environment variables; it does not automatically open `.env`. The complete template and comments are in [`.env.example`](.env.example), with deployment details in [INSTALLATION.md](docs/INSTALLATION.md#configuration).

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

---

## Usage

Start Liora as shown above, link the device, and send a command using the default prefixes `.`, `!`, or `/`:

```text
.menu
.help
.ping
```

The available commands depend on the installed plugins and configuration. See [PLUGINS.md](docs/PLUGINS.md) for the plugin contract, examples, permissions, reload behavior, and owner-only file management.

---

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

---

## Automated installer

The repository includes [`install.sh`](install.sh) and modules under [`scripts/shell/`](scripts/shell/). Review them before running the installer. It can install system packages, clone and check out a revision, install dependencies, write `.env`, and create a service and `bot` CLI; some steps may require elevated privileges.

```bash
bash install.sh --help
bash install.sh --pm pnpm
```

The installer supports several package-manager and service-backend options. The committed `pnpm-lock.yaml` is the canonical dependency lockfile for manual and CI installation. See [INSTALLATION.md](docs/INSTALLATION.md#automated-installation) for options and operational responsibilities.

---

## Development

```bash
pnpm check
pnpm lint
pnpm test
```

Tests are organized under `tests/unit`, `tests/integration`, and `tests/regression`. See [CONTRIBUTING.md](.github/CONTRIBUTING.md) for the contribution workflow and the checks appropriate to your change.

---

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

---

## Security and operator responsibilities

- Never commit `.env`, `src/database/`, authentication databases, session files, or other secrets.
- Anyone with your authentication data may be able to access the linked WhatsApp session. If it leaks, remove the linked device in WhatsApp and pair again.
- Owner commands grant substantial control over the host. Keep `OWNERS` limited to people you trust.
- Review every plugin before installing it. Plugins are not isolated from the bot process.
- External download and upload services can receive your content and may retain it according to their own policies.
- Report vulnerabilities privately to [liora.bot.official@gmail.com](mailto:liora.bot.official@gmail.com). Do not open a public issue. See [SECURITY.md](.github/SECURITY.md).

---

## Troubleshooting

| Problem | What to check |
| --- | --- |
| Configuration changes have no effect | Confirm the process loads `.env` or receives the variables from its service/environment. |
| No pairing code appears | Check for an existing session and the configured browser/pairing method; review startup logs. |
| Pairing fails | Confirm the phone-number format and request a new code through the displayed linking method. |
| Media commands fail | Confirm `ffmpeg -version` works for the user running Liora. |
| Startup fails after an update | Check the Node.js version, reinstall with `pnpm install --frozen-lockfile`, and review release notes. |
| Database is locked | Stop duplicate Liora instances using the same database; do not remove SQLite files while running. |
| More diagnostic output is needed | Set `LOG_LEVEL=debug` or `BAILEYS_LOG_LEVEL=debug`, then remove private data before sharing logs. |

---

## Contributing and project documents

Read [CONTRIBUTING.md](.github/CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](.github/CODE_OF_CONDUCT.md) before contributing. The [documentation index](docs/README.md) explains ownership and navigation.

For AI-assisted development, start with [AGENTS.md](AGENTS.md); the public engineering charter is [PROJECT.md](PROJECT.md).

---

## License

Licensed under the [Apache License 2.0](LICENSE). Keep the applicable copyright and license notices when redistributing.

---

## Disclaimer

Liora is an independent project. It is not affiliated with, endorsed by, or sponsored by WhatsApp or Meta, and it does not use the official WhatsApp Business Platform API. WhatsApp and related marks belong to their respective owners.

Using unofficial clients and automation may violate WhatsApp's terms and can result in account restrictions or bans. You are responsible for how you use this software, including compliance with the [WhatsApp Terms of Service](https://www.whatsapp.com/legal/terms-of-service) and applicable laws. Do not use it for spam, harassment, surveillance, or unsolicited bulk messaging.

The software is provided "as is", without warranty, as described in the license.

---

<p align="center">
  <sub>Built with <a href="https://github.com/WhiskeySockets/Baileys">Baileys</a> · Powered by <a href="https://nodejs.org">Node.js</a></sub>
</p>
