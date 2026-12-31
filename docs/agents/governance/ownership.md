# Ownership and Decision Making

## Responsibility

| Role | Holder | Responsibility |
| --- | --- | --- |
| Owner and maintainer | Naruya Izumi | direction, approvals, releases, production |
| AI agents | assigned per task | investigation, proposals, implementation, tests, reports |
| Contributors | as invited | changes through pull requests |

The owner is accountable for Liora. Agents are responsible for the accuracy of their own work and reports.

## Goals

The owner wants a reliable, resource-efficient, understandable WhatsApp bot. See [mission](../identity/mission.md). When a feature and reliability conflict, choose reliability.

## Decision Making

| Decision | Who |
| --- | --- |
| Implementation detail inside the task | agent |
| Behavior change, new dependency, schema, architecture | owner |
| Release, deploy, version bump | owner |

For owner decisions, present the options, a recommendation, the trade-off and what happens if nothing changes.

Record lasting technical decisions in the pull request. Add changelog entries for user-visible changes without rewriting historical entries.
