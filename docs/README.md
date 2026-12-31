<a id="top"></a>

# Documentation

<div align="center">

[![EN](../.github/assets/badge-lang-en.svg)](README.md)
[![ID](../.github/assets/badge-lang-id.svg)](README.id.md)

</div>

<img src="../.github/assets/readme-signal.svg" alt="" width="100%">

This index describes the documentation owned by Liora and where to find it. The implementation and configuration are the source of truth; historical documents do not override them.

## Public project documentation

- [README.md](../README.md) — project overview, quick start, capabilities, limitations, and navigation.
- [PROJECT.md](../PROJECT.md) — project charter, engineering standards, and human/AI decision boundaries.
- [CHANGELOG.md](../CHANGELOG.md) — historical release and change records. Preserve old entries when updating current documentation.

## Technical guides

| Guide | Purpose |
| --- | --- |
| [INSTALLATION.md](INSTALLATION.md) | Prerequisites, manual and automated installation, environment configuration, service operation, and troubleshooting. |
| [PLUGINS.md](PLUGINS.md) | Plugin contract, permissions, lifecycle, examples, subcommands, and owner-only file management. |
| [API.md](API.md) | Internal utility modules and their actual interfaces. This is not a public HTTP API or a stable SDK. |

These guides live under `docs/` because they are technical references, not GitHub community-health files.

## Agent references

AI agents start with [AGENTS.md](../AGENTS.md). The modular references are grouped as follows:

- [Identity](agents/identity/overview.md) — project identity and working principles.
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
| Root `README.md`, `PROJECT.md`, and `docs/` | Public project, installation, plugin, and internal technical documentation. |
| `.github/` | GitHub community files and workflow configuration. |
| `docs/agents/` | Agent-only task and operational references. |
| `CHANGELOG.md` and `docs/changes/` | Historical records; do not rewrite them to fit current behavior. |

When behavior changes, update the relevant guide in the same change. When files move, update every reference and run the documentation link checks described in [CONTRIBUTING.md](../.github/CONTRIBUTING.md#documentation).

<p align="center">
  <a href="#top"><img src="../.github/assets/badge-back-to-top.svg" alt="Back to top"></a>
  <a href="README.md"><img src="../.github/assets/badge-lang-en.svg" alt="English"></a>
  <a href="README.id.md"><img src="../.github/assets/badge-lang-id.svg" alt="Bahasa Indonesia"></a>
</p>

<img src="../.github/assets/readme-footer.svg" alt="Animated Liora footer" width="100%">
