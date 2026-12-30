<div align="center">

<img src=".github/assets/banner.png" alt="Liora banner" width="100%">

# Liora

A plugin-based WhatsApp bot built with JavaScript and [Baileys](https://github.com/WhiskeySockets/Baileys).

[![CI](https://github.com/naruyaizumi/liora/actions/workflows/ci.yml/badge.svg)](https://github.com/naruyaizumi/liora/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/naruyaizumi/liora?include_prereleases)](https://github.com/naruyaizumi/liora/releases)
[![License](https://img.shields.io/github/license/naruyaizumi/liora)](LICENSE)
[![Baileys](https://img.shields.io/github/package-json/dependency-version/naruyaizumi/liora/baileys?label=baileys)](package.json)
[![Node.js](https://img.shields.io/badge/tested%20on-Node.js%2022%20%7C%2024%20%7C%2026-339933?logo=nodedotjs&logoColor=white)](#compatibility)
![ESM](https://img.shields.io/badge/module-ESM-f7df1e?logo=javascript&logoColor=black)

![Tokens](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fnaruyaizumi%2Fliora%2Fbadges%2Ftokens.json)
![Top language](https://img.shields.io/github/languages/top/naruyaizumi/liora)
![Code size](https://img.shields.io/github/languages/code-size/naruyaizumi/liora)
![Last commit](https://img.shields.io/github/last-commit/naruyaizumi/liora)
![Commit activity](https://img.shields.io/github/commit-activity/m/naruyaizumi/liora)
![Contributors](https://img.shields.io/github/contributors/naruyaizumi/liora)
![Issues](https://img.shields.io/github/issues/naruyaizumi/liora)
![Pull requests](https://img.shields.io/github/issues-pr/naruyaizumi/liora)
![Stars](https://img.shields.io/github/stars/naruyaizumi/liora)
![Forks](https://img.shields.io/github/forks/naruyaizumi/liora)

[Installation](.github/INSTALLATION.md) · [Usage](#usage) · [Plugins](.github/PLUGINS.md) · [Contributing](.github/CONTRIBUTING.md) · [Security](.github/SECURITY.md)

</div>

## Overview

Liora is an open-source WhatsApp bot for developers who want to run and customize their own instance. Commands are organized as plugins, and authentication data is stored in SQLite.

Behavior may change between versions. Check the release notes before upgrading.

## Requirements

- Node.js. See [Compatibility](#compatibility).
- [pnpm](https://pnpm.io/) 12 and Git.
- FFmpeg for media features.
- A Linux environment if you use the automated installer.
- A WhatsApp account to link.

## Development

```bash
pnpm lint
pnpm test
pnpm check
```

## Quick start

```bash
git clone https://github.com/naruyaizumi/liora.git
cd liora
pnpm install --frozen-lockfile
cp .env.example .env
pnpm start
```

On Linux, the installer can set up system packages and a systemd service. It may require root privileges, so read [`install.sh`](install.sh) before running it.

```bash
curl -fsSL https://raw.githubusercontent.com/naruyaizumi/liora/main/install.sh -o install.sh
less install.sh
bash install.sh
```

## Configuration

Liora reads its configuration from `.env`:

```dotenv
OWNERS=["1234567890"]
PAIRING_NUMBER=6281234567890
PAIRING_CODE=
WATERMARK=Liora
AUTHOR=Your Name
STICKPACK=Liora
STICKAUTH=Your Name
THUMBNAIL_URL=https://example.com/thumbnail.jpg
SELF=false
LOG_LEVEL=info
LOG_PRETTY=true
LOG_COLORIZE=true
LOG_TIME_FORMAT=HH:MM
LOG_IGNORE=pid,hostname
BAILEYS_LOG_LEVEL=silent
```

| Variable | Description |
| --- | --- |
| `OWNERS` | JSON array of owner identifiers. Use WhatsApp LIDs, not phone numbers. |
| `PAIRING_NUMBER` | Number to link, in international format without `+` or spaces. |
| `PAIRING_CODE` | Optional custom pairing code of 8 alphanumeric characters. |
| `SELF` | Set to `true` to restrict command use based on owner checks. |
| `LOG_LEVEL` | Application log level. |
| `BAILEYS_LOG_LEVEL` | Baileys log level. |

## Usage

1. Start Liora with `yarn start`.
2. On your phone, open **Linked Devices** and choose **Link a Device**.
3. Choose to link with a phone number and enter the code shown in the console.
4. Send `.menu` to the bot.

With the systemd service:

```bash
sudo systemctl start liora
sudo systemctl status liora
sudo journalctl -u liora -f
```

## Commands

The installer provides a `bot` CLI:

| Command | Description |
| --- | --- |
| `bot config` | Review or edit configuration |
| `bot start` | Start the service |
| `bot status` | Show service status |
| `bot log` | Follow service logs |

Chat commands depend on the installed plugins. Common prefixes are `.`, `!` and `/`.

| Command | Description |
| --- | --- |
| `.menu`, `.help` | Show the command menu |
| `.ping` | Check response latency |

## Architecture

```mermaid
flowchart LR
    WA[WhatsApp] <--> B[Baileys]
    B <--> H[Message handler]
    H --> P[Plugins in src/plugins]
    B --> A[(SQLite auth state)]
    H --> D[(SQLite data)]
```

The entry point is `src/main.js`. See [PLUGINS.md](.github/PLUGINS.md) and [API.md](.github/API.md) for details.

## Compatibility

| Component | Version |
| --- | --- |
| Node.js | 22, 24 and 26 LTS, tested in CI. |
| Baileys | See [`package.json`](package.json) |
| Module system | ESM |

## Security

- Never commit `.env`, authentication databases or session files. Anyone holding your auth data may be able to access your linked session.
- If auth data leaks, remove the linked device in WhatsApp and pair again.
- Only install plugins you have reviewed. Plugins run with the same permissions as the bot.

Report vulnerabilities privately to [liora.bot.official@gmail.com](mailto:liora.bot.official@gmail.com). Do not open a public issue. See [SECURITY.md](.github/SECURITY.md).

## Troubleshooting

| Problem | What to check |
| --- | --- |
| No pairing code appears | An existing session may be present. Check `PAIRING_NUMBER` and the startup logs. |
| Pairing fails | Confirm the number format, then request a new code. |
| Media commands fail | Confirm `ffmpeg -version` works for the user running the bot. |
| Startup errors after an update | Check your Node.js version, run `pnpm install` again and review the release notes. |
| Not enough detail in logs | Set `LOG_LEVEL=debug` or `BAILEYS_LOG_LEVEL=debug`. Remove private data before sharing logs. |

## Development

```bash
yarn install
yarn add -D eslint @eslint/js globals
yarn eslint . --config ./.github/eslint.config.js
```

Test changes against a WhatsApp account you control.

## Contributing

Bug reports and pull requests are welcome. Read the [Contributing Guidelines](.github/CONTRIBUTING.md) and [Code of Conduct](.github/CODE_OF_CONDUCT.md) first.

Questions can be asked in the [WhatsApp group](https://chat.whatsapp.com/FtMSX1EsGHTJeynu8QmjpG).

## License

Licensed under the [Apache License 2.0](LICENSE). Keep the applicable copyright and license notices when redistributing.

## Disclaimer

Liora is an independent project. It is not affiliated with, endorsed by or sponsored by WhatsApp or Meta, and it does not use the official WhatsApp Business Platform API. WhatsApp and related marks belong to their respective owners.

Using unofficial clients and automation may violate WhatsApp's terms and can result in account restrictions or bans. You are responsible for how you use this software, including compliance with the [WhatsApp Terms of Service](https://www.whatsapp.com/legal/terms-of-service) and applicable laws. Do not use it for spam, harassment, surveillance or unsolicited bulk messaging.

The software is provided "as is", without warranty, as described in the license.

---

Maintained by [Naruya Izumi](https://github.com/naruyaizumi) and [contributors](https://github.com/naruyaizumi/liora/graphs/contributors).
