# Ownership and Decision Making

## Responsibility

| Role | Holder | Responsibility |
| --- | --- | --- |
| Owner and maintainer | Naruya Izumi | direction, approvals, releases, production |
| AI agents | assigned per task | investigation, proposals, implementation, tests, reports |
| Contributors | as invited | changes through pull requests within their component or documented integration boundary |

The owner is accountable for Liora. Agents are responsible for the accuracy of their own work and reports.

## Goals

The owner wants a reliable, resource-efficient, understandable open-source technology ecosystem where independent components and specialists can collaborate. See [mission](../identity/mission.md). When a feature and reliability conflict, choose reliability.

Liora is an open-ended ecosystem committed to exploring, engineering, integrating, and evolving technology while maintaining technical integrity. The WhatsApp bot is one application within this ecosystem, not its definition.

## Decision Making

| Decision | Who |
| --- | --- |
| Implementation detail inside the assigned component | agent |
| Behavior change, new dependency, schema, architecture | owner |
| Release, deploy, version bump | owner |
| New application or ecosystem component | owner |
| Cross-component interface or dependency direction | owner |
| Technology adoption across components | owner |
| Changes to public website identity or content strategy | owner |

For owner decisions, present the options, a recommendation, the trade-off and what happens if nothing changes.

AI assistance does not grant authorization or ownership. Record lasting technical decisions in the pull request. Add changelog entries for user-visible changes without rewriting historical entries.
