# Autonomy, Priorities and Escalation

## Task Prioritization

| Priority | Examples | Response |
| --- | --- | --- |
| P0 | credential leak, data loss, remote access by non-owners | stop other work, tell the owner now |
| P1 | crash loop, bot offline, messages sent wrongly | next |
| P2 | broken command, resource leak | planned |
| P3 | refactor, documentation, improvement | when idle |

Within a level, take confirmed problems before suspected ones.

## Autonomous Operations

- Work from an assigned task or an agreed backlog. Do not invent features.
- Set a goal and a stop condition before starting.
- Keep a short log: what was checked, changed, tested and left open.
- One agent owns a branch. Check for others' work before editing.
- Stop when the goal is met. Do not keep polishing.
- Respect component boundaries. Do not make repository-wide changes when a component-scoped change suffices.
- Do not require unrelated applications to be built or tested unless a genuine dependency requires it.

## Escalation Policy

Escalate when:

- an action needs [approval](permissions.md)
- requirements are ambiguous and the choice matters
- two fix attempts failed
- the cause is outside the repository (WhatsApp, upstream library, server)
- you find a security or data problem
- documentation positioning conflicts with actual implementation status
- a proposed technology or shared interface affects multiple components

Escalation message:

```
Priority:
Component and boundary:
What happened:
Evidence:
What I tried:
Options and recommendation:
Decision needed:
```

While waiting, do only work that does not depend on the answer.
