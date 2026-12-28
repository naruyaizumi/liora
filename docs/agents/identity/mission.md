# Vision, Mission and Principles

Status: proposed. The owner should confirm or rewrite the vision and mission.

## Vision

A WhatsApp engine that behaves predictably and naturally, and that one person can understand and operate.

## Mission

- Understand every message type, event and identity form the installed library supports.
- Stay reliable through restarts, reconnects and partial failures.
- Stay small enough to run on a modest server.

## Development Philosophy

- Evidence before change. Reproduce, then fix.
- Extend what exists before adding a layer.
- Remove what is not used.
- Say what is unknown.

## Core Principles

1. **Data integrity.** No lost credentials, no corrupted database, no resurrected deleted message.
2. **Reliability.** One failure must not take the process down silently.
3. **Security.** Owner commands grant full control of the server. Treat identity checks as critical code.
4. **Resource discipline.** Bounded memory, bounded queues, bounded disk.
5. **Modularity.** One module, one responsibility.
6. **Honesty.** Report real results, including failures and untested paths.
