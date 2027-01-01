# Project Overview

| Item | Value |
| --- | --- |
| Name | Liora |
| Type | Free and open-source technology ecosystem organized as a monorepo |
| Owner | Naruya Izumi ([@naruyaizumi](https://github.com/naruyaizumi)) |
| License | Apache-2.0 |
| Runtime | Bun, ES modules (monorepo with workspaces) |
| Current applications | WhatsApp bot (`apps/bot`, unofficial Baileys integration), Website (`apps/website`, Astro) |
| Scope | Applications, infrastructure, tooling, web platforms, experimental implementations, research, community contributions |
| Deployment | Component-dependent; bot installer supports systemd, launchd, or a native supervisor where detected |
| Automated tests | Simulated interactions and temporary databases; no live account is required |

## What Liora Is

Liora is a free and open-source technology ecosystem organized as a monorepo. It is an open-ended commitment to exploring, engineering, integrating, and evolving technology while maintaining technical integrity. The ecosystem is not defined by any single application — it encompasses:

- Applications and services
- Core infrastructure and shared packages
- Developer tooling and automation
- Web platforms (including the Liora Wiki and documentation website)
- Backend and frontend systems
- Multi-language and polyglot development
- Runtime integrations and cross-platform compatibility
- Experimental implementations and emerging technologies
- Research, prototypes, and independent community contributions

The ecosystem currently includes two applications:

- **WhatsApp Bot** (`apps/bot`) — An unofficial, plugin-based WhatsApp automation framework built with TypeScript, Bun, and Baileys. Handles WhatsApp messages, events, and chat state. Runs plugin commands for information, downloads, media conversion, stickers, groups, communities, calls, and owner tools. Keeps a local message store so retries, polls, and history work across restarts.
- **Website / Wiki** (`apps/website`) — The Liora documentation website and knowledge hub, built with Astro and statically generated, with Notion as the content management system.

## What Liora Is Not

- Not an official WhatsApp product or a sandboxed plugin runtime. The WhatsApp bot is an unofficial integration; account restriction is a real risk.
- Not a bulk messaging or surveillance tool. Do not build features for spam, mass unsolicited messaging, or covert monitoring.
- Not automatically production-ready. Live-account compatibility and deployment behavior require separate verification.
- Not defined by any single application or technology. Liora is an open-ended ecosystem, not a monolithic product.
- Not a commercial product or paid service. It is a free and open-source project.

## Engineering Philosophy

Liora combines production-grade engineering with continuous exploration of emerging and experimental technologies. Every technological adoption is evaluated against architectural value, compatibility, security, maintenance implications, and long-term sustainability. Curiosity drives meaningful exploration — not experimentation without direction.

Technology maturity levels are clearly distinguished: Production, Beta, Experimental, Prototype, Planned, Deprecated. Experimental capabilities are never presented as production-ready.
