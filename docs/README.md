<a id="top"></a>

# Documentation

This index describes the documentation owned by Liora and where to find it. Implementation, configuration, installed packages, tests, and CI configuration are the source of truth; historical documents do not override them.

Liora is an evolving, free and open-source technology ecosystem and shared engineering environment. Documentation is organized by audience and responsibility so contributors can work within their domain without reading unrelated implementations.

## Documentation hierarchy

| Level | Location | Purpose |
| --- | --- | --- |
| Root identity and charter | [README.md](../README.md), [PROJECT.md](../PROJECT.md) | Ecosystem identity, scope, principles, current components, architecture, and decision boundaries |
| Component documentation | [apps/bot/README.md](../apps/bot/README.md), [apps/website/README.md](../apps/website/README.md) | Individual purpose, technologies, dependencies, interfaces, commands, tests, maturity, limitations, and contribution entry points |
| Developer documentation | [.github/CONTRIBUTING.md](../.github/CONTRIBUTING.md), the guides below | Practical setup, development, testing, technical reference, and contribution instructions organized by responsibility |
| Agent instructions | [AGENTS.md](../AGENTS.md), [docs/agents/](agents/) | Repository-wide rules and component-specific boundaries for AI-assisted development |
| Public website | [apps/website/](../apps/website/) | Public identity, engineering philosophy, component information, and links to authoritative documentation |
| Historical records | [CHANGELOG.md](../CHANGELOG.md), and `docs/changes/` if present | Historical release and change records; not current implementation guidance |

Avoid duplicating large blocks of shared principles. Link to the authoritative document for each topic.

## Public project documentation

- [README.md](../README.md) — ecosystem overview, current components, engineering philosophy, development entry points, and navigation.
- [PROJECT.md](../PROJECT.md) — canonical charter, component boundaries, technology adoption principles, maturity levels, and human/AI decision boundaries.
- [CHANGELOG.md](../CHANGELOG.md) — historical release and change records. Preserve old entries when updating current documentation.

## Component documentation

- [apps/bot/README.md](../apps/bot/README.md) — the unofficial WhatsApp bot component, including its architecture, commands, tests, interfaces, limitations, and contributor entry point.
- [apps/website/README.md](../apps/website/README.md) — the Astro documentation website, including Notion ingestion, search, testing, and deployment workflow.

## Bot technical guides

These guides are specific to `apps/bot`; they are not ecosystem-wide setup instructions.

| Guide | Purpose |
| --- | --- |
| [INSTALLATION.md](INSTALLATION.md) | Bot prerequisites, manual and automated installation, environment configuration, service operation, and troubleshooting. |
| [PLUGINS.md](PLUGINS.md) | Bot plugin contract, permissions, lifecycle, examples, subcommands, and owner-only file management. |
| [API.md](API.md) | Bot internal utility modules and their actual interfaces. This is not a public HTTP API or a stable SDK. |

## Agent references

AI agents start with [AGENTS.md](../AGENTS.md). The modular references are grouped as follows:

- [Identity](agents/identity/overview.md) — ecosystem identity and working principles.
- [Engineering](agents/engineering/architecture.md) — architecture, stack, standards, security, testing, and workflows.
- [Governance](agents/governance/ownership.md) — ownership, permissions, autonomy, and escalation.

Agent references are operational instructions, not public governance policies.

## Historical changes

`CHANGELOG.md` is the current historical record. No `docs/changes/` snapshots are present in the current tree; if that directory is added later, its files must be treated as historical snapshots rather than current technical guidance.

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
| Root `README.md` and `PROJECT.md` | Public ecosystem identity, engineering principles, and decision boundaries. |
| `apps/*/README.md` | Component-specific implementation and contributor documentation. |
| `docs/` | Public technical guides and the documentation index. |
| `.github/` | GitHub community files and workflow configuration. |
| `docs/agents/` | Agent-only task and operational references. |
| `apps/website/` | Public documentation website and its content. |
| `CHANGELOG.md` and `docs/changes/` if present | Historical records; do not rewrite them to fit current behavior. |

When behavior changes, update the relevant component guide in the same change. When files move, update every reference and run the documentation link checks described in [.github/CONTRIBUTING.md](../.github/CONTRIBUTING.md#documentation).

<p align="center">
  <a href="#top">Back to top</a>
</p>
