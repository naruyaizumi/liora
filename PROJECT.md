<a id="top"></a>

# Project Charter and Engineering Standards

<div align="center">

[![EN](.github/assets/badge-lang-en.svg)](PROJECT.md)
[![ID](.github/assets/badge-lang-id.svg)](PROJECT.id.md)

</div>

<img src=".github/assets/readme-signal.svg" alt="" width="100%">

## Purpose

This document records Liora's identity, engineering expectations, and decision boundaries. It is a project charter, not a public governance policy, release commitment, or substitute for the task-specific instructions in [AGENTS.md](AGENTS.md) and the contributor workflow in [CONTRIBUTING.md](.github/CONTRIBUTING.md).

## Identity and direction

Liora is an open-source, plugin-based WhatsApp automation framework written in JavaScript ES modules. It uses Node.js and Baileys, organizes commands under `src/plugins/`, and keeps authentication and message data in separate SQLite databases.

The project favors software that one maintainer can understand and operate: reliable behavior, clear module boundaries, bounded resource use, security-conscious defaults, and incremental change. It is not an official WhatsApp product and does not use the official WhatsApp Business Platform API.

The owner, Naruya Izumi, directs the project. Contributors and AI agents perform assigned work through reviewable changes; they do not acquire release, production, or security decision authority by participating.

## Architectural expectations

- Preserve the entry point and responsibilities of `src/main.js`, `src/handler.js`, and the modules under `src/lib/core/`.
- Keep socket, message, plugin-loading, and store responsibilities separated. Do not collapse them into a single framework layer without a demonstrated need.
- Load plugins recursively from `src/plugins/` using the existing ESM contract. Preserve cleanup and reload behavior so listeners and timers do not accumulate.
- Keep the Baileys authentication database separate from the message store. Runtime files belong under `src/database/` and must not be committed.
- Respect the import aliases in `package.json`: `#core/*` maps to `src/lib/core/*`, and `#lib/*` maps to `src/lib/*`.
- Keep `src` independent of tests and tooling. Follow the existing dependency-cruiser boundaries.
- Prefer the smallest change that solves the demonstrated problem. Do not introduce abstractions, features, or dependencies merely to make the codebase look larger.

## Maintainability and code quality

- Use ES modules, `async`/`await`, four-space indentation, double quotes, and semicolons, following nearby files.
- Preserve existing file headers where present and use clear, specific names. Core modules generally use concise lowercase names; plugin files use `<category>-<name>.js`.
- Read a module and its callers before changing it. Keep one logical change per branch.
- Await or return asynchronous replies and sends. Handle errors where context or recovery is possible; do not hide failures with empty or misleading catches.
- Keep public documentation, tests, and implementation synchronized when behavior or interfaces change.

## Security-conscious development

- Treat owner and admin identity checks as critical security code. Use server-provided sender identities and LID/phone mappings, never message text or display names as proof of identity.
- Never expose, commit, copy, or delete `.env`, authentication databases, session files, or user data. Report suspected exposure immediately.
- Validate external input and use parameterized store operations. Do not pass untrusted input to a shell; use an argument array where a process must be spawned.
- Use `safeFetch` for untrusted outbound URLs and preserve its timeout, redirect, address, and size protections.
- Remember that plugins are not sandboxed. Owner evaluation, shell, file, and call features can have host-level impact and require explicit human review.
- External upload and downloader services are trust boundaries. Do not describe them as private, encrypted, or guaranteed to retain data for a particular period without evidence.

## Performance and resource discipline

- Bound memory, queues, downloads, temporary files, and background work. Stream large media to disk instead of buffering it.
- Use the existing workspace and job helpers for media work, including `runJob`, `withWorkspace`, and `saveTo` where appropriate.
- Remember that `node:sqlite` is synchronous. Batch related writes in transactions and avoid unbounded queries.
- Load optional heavy modules on demand and clean up timers, listeners, processes, and temporary directories.
- Measure before optimizing. Report the command, environment, and result; do not invent benchmarks.

## Dependency and runtime management

- Use the Node.js range in `package.json` and the pnpm version and lockfile recorded there. Manual and CI installation uses `pnpm install --frozen-lockfile`.
- The project is ESM-only. Verify Baileys and other library APIs against the installed package and its type declarations before using them.
- FFmpeg is required for media conversion. Native dependencies may require platform build tools; document that requirement instead of assuming every host can install them.
- Adding, removing, or upgrading a dependency requires human approval. Do not change versions or lockfiles as part of an unrelated task.
- The installer can select other package managers, but the committed pnpm lockfile remains the reproducible development and CI reference.

## Testing and validation

- Run the checks appropriate to the change: `pnpm check`, `pnpm lint`, and `pnpm test` are the baseline; use the other configured checks when the affected area warrants them.
- `pnpm check` is a syntax check, not a substitute for behavioral tests. Use Vitest unit, integration, and regression tests as appropriate.
- Use temporary directories and databases with stubbed WhatsApp interactions. Label results as simulated or live; never present a simulation as a live-account test.
- Add a regression test for a fixed bug when the behavior can be tested safely. For permissions, cover allowed and denied cases.
- Do not claim production readiness, live WhatsApp compatibility, security, or performance without supporting evidence.

## Compatibility and reliability

- Preserve backward compatibility where practical and document breaking changes, migration steps, and rollback implications.
- Keep the socket and event listeners stable across reconnects and plugin reloads. Shutdown should drain work and clean up resources.
- Preserve the separation and permissions of the authentication and message-store databases. Do not perform migrations or destructive database operations without approval.
- CI's Node.js 22, 24, and 26 matrix describes configured validation, not a guarantee for every runtime or platform.
- The current package version is a release candidate. Release suffixes and workflow behavior must be read from the actual configuration rather than assumed.

## Release and maintenance principles

- Keep `main` reviewable and deployable. Human approval is required for merges, pushes to `main`, tags, releases, version changes, and deployments.
- Preserve historical changelog entries. Add new user-visible changes without rewriting old records to match current behavior.
- Release automation runs the repository's configured verification and creates release artifacts according to the workflow. It does not remove the maintainer's responsibility to review the result.
- Do not invent a support window, backport commitment, compatibility promise, or maintenance guarantee.

## Human ownership and AI-assisted development

Humans own architecture, dependencies, releases, production operation, security-sensitive changes, and acceptance of risk. AI agents may investigate, propose, implement assigned changes, run isolated checks, and prepare documentation or pull requests within the task's authorization.

Agents must ask before actions with irreversible or externally visible impact, including real-account messages or calls, credential or database operations, dependency changes, production service changes, and external posts. They must stop and escalate when requirements conflict or evidence is insufficient.

Agent-specific instructions and modular references live in [AGENTS.md](AGENTS.md) and [`docs/agents/`](docs/agents/). Public contributor workflow is separate in [CONTRIBUTING.md](.github/CONTRIBUTING.md).

## Documentation ownership

- `README.md` and `docs/` contain public project and technical documentation.
- `.github/` contains GitHub-recognized community files and repository automation configuration.
- `docs/agents/` contains agent-only operational references; these are not public governance policies.
- `CHANGELOG.md` and `docs/changes/` are historical records, not current implementation references.

Documentation changes must describe verifiable behavior, preserve useful history, and avoid duplicating the charter, contributor guide, or agent references.

<p align="center">
  <a href="#top"><img src=".github/assets/badge-back-to-top.svg" alt="Back to top"></a>
  <a href="PROJECT.md"><img src=".github/assets/badge-lang-en.svg" alt="English"></a>
  <a href="PROJECT.id.md"><img src=".github/assets/badge-lang-id.svg" alt="Bahasa Indonesia"></a>
</p>

<img src=".github/assets/readme-footer.svg" alt="Animated Liora footer" width="100%">
