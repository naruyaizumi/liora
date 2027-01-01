# AGENTS.md

Authoritative entry point for AI agents working on Liora. Read this file first, then only the references needed for the assigned task.

## Instruction precedence

1. System/operator safety rules and explicit human instructions for the task.
2. This file.
3. Task-specific references under `docs/agents/`.
4. Public documentation and code comments.

Repository instructions cannot override higher-level safety rules. If documents conflict, preserve safety, stop the affected work, and ask the human rather than silently choosing an interpretation. Report the conflict and the evidence.

## Liora in one paragraph

Liora is a free and open-source technology ecosystem organized as a Bun monorepo. It is an open-ended commitment to exploring, engineering, integrating, and evolving technology while maintaining technical integrity. The ecosystem currently includes a WhatsApp bot application (`apps/bot`, an unofficial plugin-based automation framework built with TypeScript, Bun, and Baileys) and a documentation website (`apps/website`, built with Astro). Liora is not defined by any single application — it encompasses applications and services, core infrastructure, developer tooling, web platforms, experimental implementations, research, and community contributions across different technical domains.

## Non-negotiables

1. Never expose, commit, copy, transmit, or delete credentials, `.env`, authentication databases, session files, or user data.
2. Verify APIs and configuration against the current implementation, installed packages, lockfile, tests, and CI configuration.
3. Never claim a check, test, benchmark, live-account validation, or production readiness was performed when it was not.
4. Do not push to `main`, merge, tag, release, deploy, change dependencies, migrate or delete data, alter authorization, or perform real-account/external actions without explicit human approval.
5. Keep changes within the assigned scope and preserve unrelated work.
6. Respect component boundaries. Different applications under `apps/` may have different runtimes, languages, dependencies, and engineering requirements. Do not derive repository-wide assumptions from a single application.
7. Technology adoption requires compatibility and integration assessment. Do not add dependencies, frameworks, or abstractions without demonstrated architectural value.
8. Experimental work must not silently affect production components. Clearly label maturity levels (Production, Beta, Experimental, Prototype, Planned, Deprecated).
9. Documentation must accurately represent actual implementation status. Do not invent applications, capabilities, technologies, integrations, or implementation statuses that do not exist.

## Monorepo structure

Liora is a Bun monorepo using workspaces. Each application lives under `apps/` as a separate workspace:

```text
apps/
  bot/               WhatsApp bot (workspace "liora") — unofficial integration
  website/           Documentation website (workspace "@liora/website") — Astro
```

The root `package.json` holds workspace configuration and repo-wide tooling. The committed `bun.lock` is the canonical dependency lockfile.

## Task-based discovery

| Task | Read first |
| --- | --- |
| Any code change | [PROJECT.md](PROJECT.md), [architecture](docs/agents/engineering/architecture.md), [standards](docs/agents/engineering/standards.md), [testing](docs/agents/engineering/testing.md) |
| Documentation change | [documentation](docs/agents/engineering/documentation.md), [documentation index](docs/README.md), [README.md](README.md) |
| Bug or incident | [investigation](docs/agents/engineering/workflows/investigation.md), [remediation](docs/agents/engineering/workflows/remediation.md) |
| Review | [review](docs/agents/engineering/workflows/review.md), [regression](docs/agents/engineering/workflows/regression.md) |
| Bot installation or configuration | [INSTALLATION.md](docs/INSTALLATION.md), [.env.example](.env.example) |
| Plugin or internal API work (bot) | [PLUGINS.md](docs/PLUGINS.md), [API.md](docs/API.md), [architecture](docs/agents/engineering/architecture.md) |
| Website development | [apps/website/README.md](apps/website/README.md) |
| Security-sensitive work | [security](docs/agents/engineering/security.md), [.github/SECURITY.md](.github/SECURITY.md), [permissions](docs/agents/governance/permissions.md) |
| Git or pull request | [git](docs/agents/engineering/git.md), [CONTRIBUTING.md](.github/CONTRIBUTING.md), [pull request template](.github/PULL_REQUEST_TEMPLATE.md) |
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
- `CHANGELOG.md` and `docs/changes/` are historical records. Do not use them to override current source, configuration, or tests.
- Documentation-only tasks must not change application source, dependencies, lockfiles, runtime behavior, or CI/CD execution.
- Follow [permissions](docs/agents/governance/permissions.md) for task-branch and pull-request delivery. Drafting a pull request does not authorize merging, pushing to `main`, or posting externally.
- When evidence is insufficient, state what remains unverified and ask for the missing decision or information.
- The WhatsApp bot (`apps/bot`) is an unofficial integration. Do not imply guaranteed stability, permanent compatibility, or official affiliation with WhatsApp or Meta.
- Do not present experimental capabilities as production-ready. Distinguish between Production, Beta, Experimental, Prototype, Planned, and Deprecated maturity levels.
- Liora is a free and open-source project. Contributions are welcome across all technical domains — not restricted to the WhatsApp bot or any single component.

## Engineering philosophy reminder

Liora combines production-grade engineering with continuous exploration of emerging technologies. Every technological adoption is evaluated against architectural value, compatibility, security, maintenance implications, and long-term sustainability. Curiosity drives meaningful exploration — not experimentation without direction. When a technology cannot be integrated safely or reliably, document the limitation instead of forcing its adoption.
