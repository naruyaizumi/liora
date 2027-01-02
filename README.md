<p align="center">
  <img src=".github/assets/banner.png" alt="Liora — an evolving open-source technology ecosystem" width="100%">
</p>

# Liora

An evolving, free and open-source technology ecosystem and shared engineering environment.

*Where Automation Evolves.*

<p align="center">

[![CI](https://img.shields.io/github/actions/workflow/status/naruyaizumi/liora/rust.yml?label=CI&labelColor=1C1C1E&color=555555&style=flat-square)](https://github.com/naruyaizumi/liora/actions/workflows/rust.yml)
[![License](https://img.shields.io/github/license/naruyaizumi/liora?label=License&labelColor=1C1C1E&color=555555&style=flat-square)](LICENSE)
[![Rust](https://img.shields.io/badge/Rust-1.95%2B-555555?labelColor=1C1C1E&style=flat-square)](https://www.rust-lang.org)

</p>

<p align="center">
  <a href="#overview">Overview</a> ·
  <a href="#ecosystem">Ecosystem</a> ·
  <a href="#engineering">Engineering</a> ·
  <a href="#components">Components</a> ·
  <a href="#contributing">Contributing</a>
</p>

## Overview

Liora is an open engineering environment where independent applications, technologies, and specialists can collaborate without being constrained by one application, programming language, runtime, framework, or technical domain.

Liora is a **Rust-native** project. The canonical application is the WhatsApp bot in
[`apps/bot-rs`](apps/bot-rs) — a modular Rust application on
[whatsapp-rust](https://github.com/oxidezap/whatsapp-rust) 0.9 with a plugin system,
SQLite storage, and a systemd deployment (see [docs/INSTALLATION-RUST.md](docs/INSTALLATION-RUST.md)).
Build, test, and lint from the repository root with Cargo (`cargo test`,
`cargo clippy -- -D warnings`, `cargo fmt --check`); official CI is
[rust.yml](.github/workflows/rust.yml).

- **Website** (`apps/website`) — the public documentation and knowledge site built with TypeScript, Astro, Notion-based build-time content ingestion, and Pagefind.

The legacy Bun/Baileys implementation in `apps/bot` is retained **only** as the current
production deployment until cutover is explicitly approved; it is not the official
development target. Historical migration notes live in `docs/architecture/`.

Liora's intended scope extends beyond these current components to independent applications and services, backend and frontend systems, shared libraries and internal tooling, developer infrastructure, web platforms and knowledge systems, integrations, research, prototypes, experimental implementations, polyglot development, and edge-oriented systems. These are directions for exploration, not claims that every capability already exists.

The bot package version is `0.0.1`. See [PROJECT.md](PROJECT.md) for the canonical charter, [CHANGELOG.md](CHANGELOG.md) for historical records, and the component READMEs for current implementation details.

## Ecosystem

**Specialized contributions. Independent components. One evolving ecosystem.**

Liora's shared infrastructure connects engineering domains without requiring every contributor to understand every component. Components should have clear responsibilities, explicit interfaces and integration points, minimal unnecessary coupling, independent development and testing where practical, and clear dependency direction.

A frontend contributor can work on the website without studying the Baileys socket lifecycle. A bot contributor does not need to understand the website's content pipeline. Infrastructure, documentation, security, research, and other specialists can work within their own domains while following shared security, review, and governance standards.

The monorepo is a coordination mechanism, not a requirement for a tightly coupled architecture. Shared infrastructure does not imply a mandatory central runtime or a uniform implementation stack.

### Current components

| Component | Purpose | Current technologies | Documentation | Current status |
| --- | --- | --- | --- | --- |
| `apps/bot-rs` | Canonical WhatsApp bot: plugin runtime on whatsapp-rust 0.9, SQLite storage | Rust, whatsapp-rust, rusqlite | [apps/bot-rs/README.md](apps/bot-rs/README.md) | Official runtime; see [docs/INSTALLATION-RUST.md](docs/INSTALLATION-RUST.md) |
| `apps/bot` | Legacy Bun/Baileys implementation | TypeScript, Bun, Baileys, `bun:sqlite` | [apps/bot/README.md](apps/bot/README.md) | Production-only until cutover; not a development target |
| `apps/website` | Public documentation and knowledge site | TypeScript, Astro, Notion, Pagefind | [apps/website/README.md](apps/website/README.md) | Implemented static site; content and deployment configuration are component-specific |
| Root tooling | Rust workspace plus formatting and repository automation | Cargo workspaces, Prettier, GitHub Actions | [Cargo.toml](Cargo.toml), [.github/workflows](.github/workflows) | Current repository tooling, not a mandate for future components |

Future components may use different languages, runtimes, databases, build systems, and deployment environments when those choices fit their responsibilities. Examples such as Rust, Go, Python, Node.js, other frontend frameworks, and edge-oriented systems are exploration areas, not statements of existing support.

## Engineering

Liora combines production-grade engineering with continuous curiosity and technical exploration.

### Curiosity, investigation, and evidence

Curiosity leads to investigation. Investigation should produce evidence. Experimentation needs clear boundaries, and adoption should be justified by engineering value rather than novelty. Performance should be measured and reported with its command and environment, not merely claimed.

### Technology adoption

Every meaningful technology adoption should consider:

1. Technical suitability and actual use cases.
2. Runtime, API, and language compatibility.
3. Dependency conflicts and ecosystem compatibility.
4. Performance and resource consumption.
5. Security and maintenance implications.
6. Build, testing, and deployment compatibility.
7. Developer experience and contribution accessibility.
8. Long-term sustainability and migration complexity.
9. Integration with existing components.
10. Whether the technology provides a meaningful improvement.

Prefer interoperability over uniformity and appropriate technology over adoption for its own sake. When a technology cannot be integrated safely or reliably, document the limitation instead of forcing adoption.

### Production quality and experimental innovation

Production-oriented components emphasize reliability, performance, resource efficiency, security, maintainability, observability, scalability where justified, developer experience, user experience and accessibility, and clear operational boundaries.

Experimental work emphasizes reproducible experiments, compatibility investigations, benchmarking, validation, transparent limitations, and separation from stable implementations. Experimental status does not excuse poor engineering, and implemented status does not by itself prove production readiness.

| Maturity | Meaning |
| --- | --- |
| Production | Established and maintained for its intended production use, with appropriate validation |
| Beta | Functional but still undergoing validation, with known limitations |
| Experimental | Actively exploring an approach or technology |
| Prototype | Early proof of concept intended to validate an idea |
| Planned | Proposed but not yet implemented |
| Deprecated | No longer recommended or maintained |

Each component's documentation must state its actual maturity and limitations. No ecosystem-wide production-readiness claim is implied.

## Components

### WhatsApp Bot (`apps/bot`)

The bot is one application within Liora, not the definition of the ecosystem. It connects to WhatsApp through Baileys, routes messages and events to plugins, and keeps authentication and message data in separate SQLite databases. Commands are organized under `apps/bot/src/plugins/`.

Read [the bot component guide](apps/bot/README.md) for its architecture, commands, tests, interfaces, limitations, and contribution entry point. The bot's call engine is experimental and disabled by default. Plugins are not sandboxed.

**Unofficial integration disclaimer:** the bot is not affiliated with, endorsed by, or officially supported by WhatsApp or Meta. It does not use the official WhatsApp Business Platform API. Stability is not guaranteed to be 100%, and compatibility may change because of external platforms, protocol changes, libraries, dependencies, or third-party services. Some functionality may be experimental or unverified. Live behavior must not be described as tested without actual verification. See [Disclaimer](#disclaimer) and [.github/SECURITY.md](.github/SECURITY.md).

### Website (`apps/website`)

The website is the public face of the ecosystem. It explains Liora's identity, engineering philosophy, components, architecture, maturity, and contribution paths while linking to source-aligned technical documentation.

Read [the website component guide](apps/website/README.md) for its Astro setup, Notion integration, search index, testing, and deployment workflow.

## Development

The canonical bot is Rust. From the repository root:

```bash
git clone https://github.com/naruyaizumi/liora.git
cd liora
cargo test
cargo clippy --all-targets -- -D warnings
cargo fmt --check
```

For the website (Astro/Notion), install its Bun workspace dependencies from the root and use the website filter:

```bash
bun install --frozen-lockfile
bun run --filter @liora/website dev
bun run --filter @liora/website check
bun run --filter @liora/website test
```

Use the explicit component commands when working on the website. You do not need to build, install, or test unrelated applications unless a genuine dependency requires it.

See [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md) for the contributor workflow and component-specific setup instructions.

## Current compatibility evidence

| Area | Current evidence |
| --- | --- |
| Bot runtime | Rust `>=1.95`; root `Cargo.toml` workspace with member `apps/bot-rs`; whatsapp-rust `0.9.0` |
| Bot storage | SQLite via rusqlite; separate `whatsapp.db` (protocol) and `liora.db` (application) |
| Website | TypeScript; Astro `^7.5.8` in `apps/website/package.json` (Bun workspace, separate toolchain) |
| CI | Rust toolchain on Ubuntu for the bot in `rust.yml`; legacy Bun checks remain in `ci.yml` only while `apps/bot` is the production deployment; the website has a separate workflow |

These statements describe the current repository. They are not compatibility guarantees for every runtime, platform, or future component.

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

## Security

- Never commit `.env`, authentication databases, session files, `apps/bot/src/database/`, or other secrets.
- Owner commands can have substantial host access. Keep `OWNERS` limited to people you trust and review every plugin.
- External upload and downloader services are independent trust boundaries with their own availability, privacy, and retention policies.
- Automated tests use simulated interactions and temporary databases; they do not establish live-account compatibility.
- Report vulnerabilities privately through [.github/SECURITY.md](.github/SECURITY.md). Do not open a public issue for a vulnerability.

## Contributing

Read [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md) and [.github/CODE_OF_CONDUCT.md](.github/CODE_OF_CONDUCT.md) before contributing. The [documentation index](docs/README.md) explains the documentation hierarchy.

Contributions are welcome across frontend and UI/UX, backend development, infrastructure and DevOps, shared packages, new language or runtime integrations, performance, security, developer tooling, documentation, research, prototypes, and new ecosystem components. You can participate according to your expertise without mastering the entire ecosystem.

For AI-assisted development, start with [AGENTS.md](AGENTS.md). AI assistance does not replace human authorization or ownership.

Questions and bug reports: [GitHub issues](https://github.com/naruyaizumi/liora/issues).

## License

Licensed under the [Apache License 2.0](LICENSE). Keep the applicable copyright and license notices when redistributing.

## Disclaimer

Liora is an independent, free and open-source project. It is not a commercial SaaS platform and is not affiliated with, endorsed by, or sponsored by WhatsApp or Meta.

The WhatsApp bot (`apps/bot`) is an unofficial integration that uses the third-party [Baileys](https://github.com/WhiskeySockets/Baileys) library. It does not use the official WhatsApp Business Platform API. WhatsApp and related marks belong to their respective owners.

Using unofficial clients and automation may violate WhatsApp's terms and can result in account restrictions or bans. The bot's behavior, compatibility, availability, and stability may vary depending on external platforms, upstream implementations, dependencies, protocol changes, and changes outside Liora's control. Liora does not guarantee 100% stability, permanent compatibility, or suitability for every production environment. Some functionality may be experimental or unverified, and live behavior must not be claimed as tested without actual verification. External limitations should be distinguished from defects in Liora's own implementation.

You are responsible for how you use this software, including compliance with the [WhatsApp Terms of Service](https://www.whatsapp.com/legal/terms-of-service) and applicable laws. Do not use it for spam, harassment, surveillance, or unsolicited bulk messaging.

The software is provided "as is", without warranty, as described in the license.
