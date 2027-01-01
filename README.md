<p align="center">
  <img src=".github/assets/banner.png" alt="Liora — open-source technology ecosystem" width="100%">
</p>

# Liora

An open-source technology ecosystem and monorepo committed to production-grade engineering, continuous exploration, and technological curiosity.

*Where Automation Evolves.*

<p align="center">

[![CI](https://img.shields.io/github/actions/workflow/status/naruyaizumi/liora/ci.yml?label=CI&labelColor=1C1C1E&color=555555&style=flat-square)](https://github.com/naruyaizumi/liora/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/naruyaizumi/liora?label=License&labelColor=1C1C1E&color=555555&style=flat-square)](LICENSE)
[![Bun](https://img.shields.io/badge/Bun-1.5.0-555555?labelColor=1C1C1E&style=flat-square)](https://bun.sh)

</p>

<p align="center">
  <a href="#overview">Overview</a> ·
  <a href="#ecosystem">Ecosystem</a> ·
  <a href="#engineering-philosophy">Engineering Philosophy</a> ·
  <a href="#development">Development</a> ·
  <a href="#contributing">Contributing</a>
</p>

## Overview

Liora is a free and open-source technology ecosystem organized as a monorepo. It is not defined by any single application — it is an open-ended commitment to exploring, engineering, integrating, and evolving technology while maintaining technical integrity.

The ecosystem currently includes:

- **WhatsApp Bot** (`apps/bot`) — An unofficial, plugin-based WhatsApp automation framework built with TypeScript, Bun, and [Baileys](https://github.com/WhiskeySockets/Baileys). This is one application within the ecosystem, not its definition.
- **Website** (`apps/website`) — The Liora Wiki and documentation website, built with Astro and statically generated, with Notion as the content management system.

Liora's scope includes, but is not limited to, applications and services, core infrastructure and shared packages, developer tooling and automation, web platforms, backend and frontend systems, multi-language and polyglot development, runtime integrations, experimental implementations, research, prototypes, and independent community contributions.

The current bot package version is `0.0.1`. See [CHANGELOG.md](CHANGELOG.md) for historical release records and [PROJECT.md](PROJECT.md) for the project's engineering charter.

## Ecosystem

### Applications

| Application | Path | Description | Status |
| --- | --- | --- | --- |
| WhatsApp Bot | `apps/bot` | Unofficial plugin-based WhatsApp automation framework using Baileys | Production (unofficial integration) |
| Website / Wiki | `apps/website` | Astro-based documentation site with Notion CMS integration | Production |

### Engineering Philosophy: Production-Grade Innovation

Liora combines production-grade engineering with continuous exploration of emerging and experimental technologies. Its engineering direction emphasizes:

- **Production-grade architecture and maintainability** — reliable behavior, clear module boundaries, bounded resource use
- **Performance and resource optimization** — efficient memory management, streaming, bounded queues
- **Modern developer experience and tooling** — Bun, TypeScript, ESLint, Prettier
- **UI/UX quality, usability, and accessibility** — consistent design tokens, keyboard navigation
- **Emerging languages, runtimes, and frameworks** — evaluated against actual project requirements
- **Edge computing and edge-oriented architectures** — exploration of distributed and edge-native patterns
- **Experimental capabilities** — clearly labeled by maturity level (Production, Beta, Experimental, Prototype, Planned, Deprecated)
- **Cross-language interoperability** — technological flexibility without fragmentation

Technology adoption is never driven by novelty alone. Every addition is evaluated against architectural value, API compatibility, runtime compatibility, dependency conflicts, performance, security, maintenance implications, and long-term sustainability.

### Technology Maturity Levels

Liora distinguishes between maturity levels to communicate actual implementation status:

| Level | Meaning |
| --- | --- |
| **Production** | Implemented, maintained, and sufficiently validated for its intended use |
| **Beta** | Implemented and available for broader evaluation, with known limitations |
| **Experimental** | Under active exploration, potentially unstable, or subject to architectural changes |
| **Prototype** | A limited implementation intended to validate an idea or technical approach |
| **Planned** | Proposed but not yet implemented |
| **Deprecated** | No longer recommended or maintained |

Experimental capabilities are never presented as production-ready. Compatibility boundaries are clearly documented.

### Mission and Philosophy: Curiosity

Curiosity is central to Liora's identity. The project exists to continuously explore, understand, experiment, and discover better ways to build technology. It values continuous learning, technical curiosity, independent experimentation, questioning existing assumptions, exploring unfamiliar technologies, learning through implementation and validation, sharing discoveries, and improving existing approaches through experimentation.

This is not experimentation without direction. Curiosity leads to meaningful exploration, engineering knowledge, better implementations, and new possibilities — while maintaining technical discipline and engineering integrity.

### Open-Source Mission and Community

Liora is a free and open-source project, not a commercial product or paid service. Contributions are welcome across different technical domains and project types — application development, infrastructure and backend engineering, frontend development and UI/UX, documentation and knowledge management, developer experience and tooling, automation and integrations, performance optimization, security and reliability, research and experimental implementations, and new applications, packages, and ecosystem extensions.

Contributors participate according to their interests, expertise, and ideas. Contribution standards, review requirements, and licensing consistency are maintained, but the definition of a valid Liora contribution is not artificially narrow.

## WhatsApp Bot (apps/bot)

The WhatsApp bot is one application within the Liora ecosystem. It connects to WhatsApp through Baileys, routes messages and events to plugins, and keeps authentication and message data in separate SQLite databases. Commands are organized by category under `apps/bot/src/plugins/`.

**Disclaimer:** Liora's WhatsApp bot is an independent, unofficial client project — not a WhatsApp or Meta product. It does not use the official WhatsApp Business Platform API. Its behavior, compatibility, availability, and stability may vary depending on external platforms, upstream implementations, dependencies, and changes outside Liora's control. Using unofficial clients and automation may violate WhatsApp's terms and can result in account restrictions or bans. See [Disclaimer](#disclaimer) for full details.

### Features

- Commands and menus.
- Media and downloaders, with FFmpeg-based conversion.
- Groups and communities.
- Owner-only tools: file management, evaluation, shell, chat, story, and call tools.
- Experimental voice/video call engine, disabled by default.

Plugins run with the bot process's privileges and are **not sandboxed** — see [Security](#security).

### Requirements

| Component | Requirement |
| --- | --- |
| Bun | `>=1.5.0`, as declared by `engines` and `packageManager` in [`package.json`](package.json) |
| Git | Required to clone or update the repository |
| FFmpeg | Required for media conversion features |
| Native build tools | May be required by dependencies with native binaries |
| WhatsApp account | Required for live use; use an account you control |

### Quick start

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

### Automated installer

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

### Configuration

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

### Usage

Start Liora as shown above, link the device, and send a command using one of the default prefixes `.`, `!`, or `/`:

```text
.menu
.help
.ping
```

The available commands depend on the installed plugins and configuration. See [PLUGINS.md](docs/PLUGINS.md) for the plugin contract, examples, permissions, reload behavior, and owner-only file management.

### Architecture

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

## Website (apps/website)

The Liora Website is the project's public documentation and knowledge hub, built with [Astro](https://astro.build) and statically generated. Notion serves as the content management system for public documentation, ingested at build time.

- **Framework:** Astro (static output)
- **Language:** TypeScript
- **Styling:** Custom CSS with design tokens
- **Content:** Notion API (build-time ingestion only)
- **Search:** Pagefind (static index)
- **Hosting:** Cloudflare Pages

See [apps/website/README.md](apps/website/README.md) for detailed setup and development instructions.

## Development

The repository is a [Bun](https://bun.sh) monorepo using workspaces. From the repository root:

```bash
bun install --frozen-lockfile
bun run check
bun run lint
bun run test
```

Tests are organized under `apps/bot/tests/unit`, `apps/bot/tests/integration`, and `apps/bot/tests/regression`. The website has its own tests under `apps/website/tests/`. See [CONTRIBUTING.md](.github/CONTRIBUTING.md) for the contribution workflow and the checks appropriate to your change.

## Compatibility

| Component | Current evidence |
| --- | --- |
| Bun | `>=1.5.0` in `package.json`; CI runs on Bun 1.5.0 |
| Module system | ESM (`"type": "module"`) |
| Package manager | bun 1.5.0 with `bun.lock` |
| Baileys (bot) | `^7.4.0` in `apps/bot/package.json`; verify the installed version in the lockfile |
| Astro (website) | `^7.5.8` in `apps/website/package.json` |
| Storage | `bun:sqlite`; separate auth and message-store databases |
| Bot package version | `0.0.1` |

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

Liora welcomes contributions across all technical domains — not just the WhatsApp bot. Whether you are interested in application development, infrastructure, frontend, documentation, developer tooling, DevOps, security, performance, research, or experimental implementations, there is a place for your expertise.

For AI-assisted development, start with [AGENTS.md](AGENTS.md); the public engineering charter is [PROJECT.md](PROJECT.md).

Questions and bug reports: [GitHub issues](https://github.com/naruyaizumi/liora/issues).

## License

Licensed under the [Apache License 2.0](LICENSE). Keep the applicable copyright and license notices when redistributing.

## Disclaimer

Liora is an independent, open-source project. It is not affiliated with, endorsed by, or sponsored by WhatsApp or Meta.

The WhatsApp bot (`apps/bot`) is an unofficial integration that uses the third-party [Baileys](https://github.com/WhiskeySockets/Baileys) library. It does not use the official WhatsApp Business Platform API. WhatsApp and related marks belong to their respective owners.

Using unofficial clients and automation may violate WhatsApp's terms and can result in account restrictions or bans. The bot's behavior, compatibility, availability, and stability may vary depending on external platforms, upstream implementations, dependencies, and changes outside Liora's control. Liora does not guarantee 100% stability, permanent compatibility, or suitability for every production environment.

You are responsible for how you use this software, including compliance with the [WhatsApp Terms of Service](https://www.whatsapp.com/legal/terms-of-service) and applicable laws. Do not use it for spam, harassment, surveillance, or unsolicited bulk messaging.

The software is provided "as is", without warranty, as described in the license.
