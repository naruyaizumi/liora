# AGENTS.md

Authoritative entry point for AI agents working on Liora. Read this file first, then only the references needed for the assigned task.

## Instruction precedence

1. System/operator safety rules and explicit human instructions for the task.
2. This file.
3. Task-specific references under `docs/agents/`.
4. Public documentation and code comments.

Repository instructions cannot override higher-level safety rules. If documents conflict, preserve safety, stop the affected work, and ask the human rather than silently choosing an interpretation. Report the conflict and the evidence.

## Liora in one paragraph

Liora is an evolving, free and open-source technology ecosystem and shared engineering environment. It is not defined by a single application, language, runtime, framework, or product category. The current repository is a Rust-native monorepo whose canonical application is the WhatsApp bot (`apps/bot-rs`, Rust/whatsapp-rust), plus a documentation website (`apps/website`, TypeScript/Astro/Notion/Pagefind). The legacy Bun app (`apps/bot`) is production-only until cutover. The intended ecosystem may also include independent applications, shared packages and tooling, backend and frontend systems, integrations, research, prototypes, polyglot development, and edge-oriented systems; those directions are not claims of existing support.

## Non-negotiables

1. Never expose, commit, copy, transmit, or delete credentials, `.env`, authentication databases, session files, or user data.
2. Verify APIs, commands, and configuration against the current implementation, installed packages, lockfile, tests, and CI configuration.
3. Never claim a check, test, benchmark, live-account validation, production readiness, or cross-component compatibility was performed when it was not.
4. Do not push to `main`, merge, tag, release, deploy, change dependencies, migrate or delete data, alter authorization, or perform real-account/external actions without explicit human approval.
5. Keep changes within the assigned scope and preserve unrelated work.
6. Respect component boundaries. Do not derive repository-wide assumptions from one application or require contributors and agents to understand unrelated domains.
7. Do not make one programming language or runtime mandatory for the ecosystem. Rust is the official runtime for the canonical bot; the website and future components may differ.
8. Technology adoption requires compatibility, integration, security, maintenance, and meaningful-value assessment. Do not add dependencies, frameworks, or abstractions without demonstrated engineering value.
9. Experimental, planned, prototype, and unverified work must not be presented as production-ready. Use the maturity levels in [PROJECT.md](PROJECT.md).
10. Documentation must accurately represent actual implementation status. Do not invent applications, capabilities, technologies, integrations, benchmarks, or implementation statuses that do not exist.
11. Documentation-only tasks must not change application behavior, source logic, dependencies, lockfiles, runtime behavior, or CI/CD execution. Website content and metadata changes are allowed only when the task explicitly authorizes public-facing content alignment.
12. AI assistance does not grant authorization or ownership. Humans retain decision authority.

## Current monorepo structure

```text
apps/
  bot/               WhatsApp bot workspace "liora" — unofficial integration
  website/           Documentation website workspace "@liora/website" — Astro
```

The root `Cargo.toml` is the canonical Rust workspace for the bot (`apps/bot-rs`); `cargo test`/`clippy`/`fmt` run from the root. The root `package.json`/`bun.lock` remain only for the legacy Bun app (`apps/bot`) and the website, which are production/legacy surfaces pending decommission — new development targets Rust.

## Component entry points

| Component or domain | Start here | Expected scope |
| --- | --- | --- |
| WhatsApp bot | [apps/bot/README.md](apps/bot/README.md), [docs/INSTALLATION.md](docs/INSTALLATION.md) | Bot setup, messaging lifecycle, plugins, storage, and operation |
| Bot plugin or internal API | [docs/PLUGINS.md](docs/PLUGINS.md), [docs/API.md](docs/API.md) | Plugin contracts, permissions, events, lifecycle, and internal helpers |
| Website / frontend | [apps/website/README.md](apps/website/README.md) | Astro pages, components, styles, Notion ingestion, search, and static build |
| Infrastructure / DevOps | [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md), [docs/INSTALLATION.md](docs/INSTALLATION.md), [.github/workflows](.github/workflows) | Build, CI/CD, installation, deployment, and observability |
| Documentation | [docs/README.md](docs/README.md), [PROJECT.md](PROJECT.md) | Documentation hierarchy, technical writing, and source-aligned guides |
| Security | [docs/agents/engineering/security.md](docs/agents/engineering/security.md), [.github/SECURITY.md](.github/SECURITY.md) | Security review, vulnerability analysis, and sensitive-data boundaries |
| Research / experimental work | [PROJECT.md](PROJECT.md), the relevant component README | Reproducible exploration with explicit maturity and validation limits |

You do not need to read or modify unrelated components unless a genuine dependency requires it.

## Task-based discovery

| Task | Read first |
| --- | --- |
| Any code change | [PROJECT.md](PROJECT.md), the relevant component README, [architecture](docs/agents/engineering/architecture.md), [standards](docs/agents/engineering/standards.md), [testing](docs/agents/engineering/testing.md) |
| Documentation change | [documentation](docs/agents/engineering/documentation.md), [documentation index](docs/README.md), [README.md](README.md) |
| Bug or incident | [investigation](docs/agents/engineering/workflows/investigation.md), [remediation](docs/agents/engineering/workflows/remediation.md) |
| Review | [review](docs/agents/engineering/workflows/review.md), [regression](docs/agents/engineering/workflows/regression.md) |
| Bot installation or configuration | [apps/bot/README.md](apps/bot/README.md), [INSTALLATION.md](docs/INSTALLATION.md), [.env.example](.env.example) |
| Plugin or internal API work | [PLUGINS.md](docs/PLUGINS.md), [API.md](docs/API.md), [architecture](docs/agents/engineering/architecture.md) |
| Website development | [apps/website/README.md](apps/website/README.md) |
| Security-sensitive work | [security](docs/agents/engineering/security.md), [.github/SECURITY.md](.github/SECURITY.md), [permissions](docs/agents/governance/permissions.md) |
| Git or pull request | [git](docs/agents/engineering/git.md), [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md), [pull request template](.github/PULL_REQUEST_TEMPLATE.md) |
| Autonomous work | [autonomy](docs/agents/governance/autonomy.md), [permissions](docs/agents/governance/permissions.md), [ownership](docs/agents/governance/ownership.md) |

## Modular index

**Identity**

- [Project overview](docs/agents/identity/overview.md)
- [Mission and working principles](docs/agents/identity/mission.md)

**Engineering**

- [Technology stack and dependencies](docs/agents/engineering/stack.md)
- [Architecture](docs/agents/engineering/architecture.md)
- [Coding standards and development](docs/agents/engineering/standards.md)
- [Security](docs/agents/engineering/security.md)
- [Testing and validation](docs/agents/engineering/testing.md)
- [Performance](docs/agents/engineering/performance.md)
- [Errors and logging](docs/agents/engineering/errors.md)
- [Git and pull requests](docs/agents/engineering/git.md)
- [Documentation](docs/agents/engineering/documentation.md)
- [Knowledge sources](docs/agents/engineering/sources.md)
- Workflows: [investigation](docs/agents/engineering/workflows/investigation.md), [remediation](docs/agents/engineering/workflows/remediation.md), [review](docs/agents/engineering/workflows/review.md), [regression](docs/agents/engineering/workflows/regression.md)

**Governance**

- [Ownership and decisions](docs/agents/governance/ownership.md)
- [Permissions and human approval](docs/agents/governance/permissions.md)
- [Autonomy, priorities, and escalation](docs/agents/governance/autonomy.md)

## Boundaries and evidence

- Agent governance documents are operational references, not public governance policies. The public charter is [PROJECT.md](PROJECT.md).
- `CHANGELOG.md` and, if present, `docs/changes/` are historical records. Do not use them to override current source, configuration, or tests.
- Documentation-only tasks must not change application source logic, dependencies, lockfiles, runtime behavior, or CI/CD execution.
- Follow [permissions](docs/agents/governance/permissions.md) for task-branch and pull-request delivery. Drafting a pull request does not authorize merging, pushing to `main`, or posting externally.
- When evidence is insufficient, state what remains unverified and ask for the missing decision or information.
- The WhatsApp bot (`apps/bot`) is an unofficial integration. Do not imply guaranteed 100% stability, permanent compatibility, official affiliation with WhatsApp or Meta, or live-account verification without evidence.
- Distinguish the bot's external dependency limitations from defects in Liora's own implementation.
- Do not present experimental capabilities as production-ready. Distinguish Production, Beta, Experimental, Prototype, Planned, and Deprecated maturity levels.
- Liora is a free and open-source project. Contributions are welcome across all technical domains, not restricted to the WhatsApp bot or any single component.
- The current root CI workflow is primarily bot-focused and repository-wide; the website has a separate workflow. Do not claim that every component already has independent CI.
- Root scripts currently delegate several checks to the bot. Use explicit component commands and document the actual scope of validation.

## Engineering philosophy reminder

Liora combines production-grade engineering with continuous exploration. Shared infrastructure connects independent components through clear boundaries and contracts; it does not impose a uniform stack. Curiosity drives investigation and evidence-based experimentation, not experimentation without direction. When a technology cannot be integrated safely or reliably, document the limitation instead of forcing its adoption.
