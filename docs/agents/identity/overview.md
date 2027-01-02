# Project Overview

| Item | Value |
| --- | --- |
| Name | Liora |
| Type | Evolving, free and open-source technology ecosystem and shared engineering environment |
| Owner | Naruya Izumi ([@naruyaizumi](https://github.com/naruyaizumi)) |
| License | Apache-2.0 |
| Current repository tooling | Cargo workspace (canonical bot) plus Bun workspaces for the legacy app/website; not a mandatory runtime for future components |
| Current applications | WhatsApp bot (`apps/bot-rs`, canonical Rust/whatsapp-rust; legacy Bun/Baileys in `apps/bot` is production-only), Website (`apps/website`, Astro) |
| Scope and direction | Independent applications, infrastructure, shared packages, tooling, web platforms, integrations, research, prototypes, polyglot development, and edge-oriented systems |
| Deployment | Component-dependent; the bot installer supports systemd, launchd, or a native supervisor where detected |
| Automated tests | Component-specific; bot tests use simulated interactions and temporary databases |

## What Liora Is

Liora is an open engineering environment where independent applications, technologies, and specialists can collaborate without being constrained by one application, language, runtime, framework, or technical domain. Its infrastructure connects engineering domains through clear boundaries, explicit interfaces, and shared standards rather than forcing a uniform stack.

The ecosystem may contain:

- Independent applications and services.
- Backend systems and frontend applications.
- Shared libraries, packages, and internal tooling.
- Developer infrastructure and automation.
- Web platforms, documentation, and knowledge systems.
- Integrations between different technologies and environments.
- Research, prototypes, and experimental implementations.
- Polyglot development and edge-oriented systems.

These are scope and direction, not claims that every capability already exists.

The current repository contains two independent applications:

- **WhatsApp Bot** (`apps/bot-rs`) — the canonical, plugin-based WhatsApp integration built with Rust and whatsapp-rust. It handles messaging events, plugin commands, media, groups, owner tools, and separate SQLite stores. The legacy Bun/Baileys version (`apps/bot`) remains only as the production deployment until cutover.
- **Website / Wiki** (`apps/website`) — the public documentation and knowledge site built with TypeScript, Astro, Notion build-time content ingestion, and Pagefind.

## What Liora Is Not

- Not an official WhatsApp product or a sandboxed plugin runtime. The bot is an unofficial integration; account restriction is a real risk.
- Not a bulk messaging or surveillance tool. Do not build features for spam, mass unsolicited messaging, or covert monitoring.
- Not automatically production-ready. Live compatibility, deployment behavior, and production readiness require component-specific evidence.
- Not defined by one application, language, runtime, or framework.
- Not a commercial SaaS platform or a collection of unrelated repositories without shared engineering standards.

## Independent specialization

Contributors should be able to work within their area of expertise without understanding unrelated components. Frontend work does not require Baileys internals; bot work does not require the website content pipeline; documentation, infrastructure, security, and research contributors can work within their own domains.

Components should have clear ownership, stable interfaces where shared, minimal unnecessary coupling, independent development and testing where practical, and clear dependency direction. The monorepo coordinates collaboration; it does not require a tightly coupled architecture or a central runtime.

## Engineering philosophy

Liora combines production-grade engineering with continuous curiosity and exploration. Every technological adoption is evaluated for suitability, compatibility, dependency impact, performance, security, maintenance, developer experience, sustainability, integration value, and meaningful improvement.

Technology maturity levels are Production, Beta, Experimental, Prototype, Planned, and Deprecated. Experimental or planned capabilities are never presented as production-ready.
