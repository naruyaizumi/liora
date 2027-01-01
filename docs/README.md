<a id="top"></a>

# Documentation

This index describes the documentation owned by Liora and where to find it. The implementation and configuration are the source of truth; historical documents do not override them.

Liora is a free and open-source technology ecosystem organized as a monorepo. Documentation covers the ecosystem's identity, engineering philosophy, architecture, applications, and contributor workflows.

## Public project documentation

- [README.md](../README.md) — ecosystem overview, identity, engineering philosophy, applications, quick start, capabilities, limitations, and navigation.
- [PROJECT.md](../PROJECT.md) — project charter, engineering standards, technology maturity levels, and human/AI decision boundaries.
- [CHANGELOG.md](../CHANGELOG.md) — historical release and change records. Preserve old entries when updating current documentation.

## Technical guides

| Guide | Purpose |
| --- | --- |
| [INSTALLATION.md](INSTALLATION.md) | Bot prerequisites, manual and automated installation, environment configuration, service operation, and troubleshooting. |
| [PLUGINS.md](PLUGINS.md) | Bot plugin contract, permissions, lifecycle, examples, subcommands, and owner-only file management. |
| [API.md](API.md) | Bot internal utility modules and their actual interfaces. This is not a public HTTP API or a stable SDK. |

These guides live under `docs/` because they are technical references, not GitHub community-health files.

## Application documentation

- [apps/website/README.md](../apps/website/README.md) — Liora Website (Astro + Notion CMS) setup, development, deployment, and content publishing workflow.

## Agent references

AI agents start with [AGENTS.md](../AGENTS.md). The modular references are grouped as follows:

- [Identity](agents/identity/overview.md) — ecosystem identity and working principles.
- [Engineering](agents/engineering/architecture.md) — architecture, stack, standards, security, testing, and workflows.
- [Governance](agents/governance/ownership.md) — ownership, permissions, autonomy, and escalation.

Agent references are operational instructions, not public governance policies.

## Historical changes

- [Change snapshot: custom Baileys build and list-based YouTube search](changes/2026-12-28-ed21945.md)

Files in `changes/` are historical snapshots. They may describe dependencies or behavior that no longer matches the current tree; use them for history, not as current technical guidance.

## Community files

GitHub-recognized community files remain in `.github/`:

- [Contributing](../.github/CONTRIBUTING.md)
- [Security](../.github/SECURITY.md)
- [Code of Conduct](../.github/CODE_OF_CONDUCT.md)
- [Code owners](../.github/CODEOWNERS)
- [Pull request template](../.github/PULL_REQUEST_TEMPLATE.md)
- [Issue templates](../.github/ISSUE_TEMPLATE/)

## Ownership at a glance

| Location | Audience and ownership |
| --- | --- |
| Root `README.md`, `PROJECT.md`, and `docs/` | Public ecosystem, installation, plugin, and internal technical documentation. |
| `.github/` | GitHub community files and workflow configuration. |
| `docs/agents/` | Agent-only task and operational references. |
| `apps/website/` | Public documentation website and its content. |
| `CHANGELOG.md` and `docs/changes/` | Historical records; do not rewrite them to fit current behavior. |

When behavior changes, update the relevant guide in the same change. When files move, update every reference and run the documentation link checks described in [CONTRIBUTING.md](../.github/CONTRIBUTING.md#documentation).

<p align="center">
  <a href="#top">Back to top</a>
</p>
