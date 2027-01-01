<a id="top"></a>

# Project Charter and Engineering Standards



## Purpose

This document records Liora's identity, engineering expectations, and decision boundaries. It is a project charter, not a public governance policy, release commitment, or substitute for the task-specific instructions in [AGENTS.md](AGENTS.md) and the contributor workflow in [CONTRIBUTING.md](.github/CONTRIBUTING.md).

## Identity and direction

Liora is a free and open-source technology ecosystem organized as a monorepo. It is an open-ended commitment to exploring, engineering, integrating, and evolving technology while maintaining technical integrity. The ecosystem is not defined by any single application — it encompasses applications and services, core infrastructure and shared packages, developer tooling and automation, web platforms, backend and frontend systems, multi-language and polyglot development, runtime integrations, experimental implementations, research, prototypes, and independent community contributions.

The ecosystem currently includes:

- **WhatsApp Bot** (`apps/bot`) — An unofficial, plugin-based WhatsApp automation framework built with TypeScript, Bun, and Baileys. This is one application within the ecosystem.
- **Website / Wiki** (`apps/website`) — The Liora documentation website and knowledge hub, built with Astro and statically generated with Notion as the CMS.

Liora's engineering direction combines production-grade architecture and maintainability with continuous exploration of emerging and experimental technologies. The project favors software that maintainers can understand and operate: reliable behavior, clear module boundaries, bounded resource use, security-conscious defaults, and incremental change.

The owner, Naruya Izumi, directs the project. Contributors and AI agents perform assigned work through reviewable changes; they do not acquire release, production, or security decision authority by participating.

## Engineering Philosophy: Production-Grade Innovation

Liora combines production-grade engineering with continuous exploration of emerging and experimental technologies. Its engineering direction emphasizes:

- **Production-grade architecture and maintainability** — reliable behavior, clear module boundaries, bounded resource use, security-conscious defaults
- **Performance and resource optimization** — efficient memory management, streaming large data to disk, bounded queues and caches
- **Modern developer experience and tooling** — Bun runtime, TypeScript, ESLint, Prettier, comprehensive test coverage
- **UI/UX quality, usability, and accessibility** — consistent design tokens, keyboard navigation, semantic HTML
- **Emerging languages, runtimes, and frameworks** — evaluated against actual project requirements, not adopted for novelty alone
- **Edge computing and edge-oriented architectures** — exploration of distributed and edge-native patterns
- **Experimental capabilities** — clearly labeled by maturity level and never presented as production-ready
- **Cross-language interoperability** — technological flexibility without architectural fragmentation

Every technological adoption is evaluated against architectural value, API compatibility, runtime and language compatibility, dependency conflicts and version constraints, performance and resource consumption, security and maintenance implications, architectural consistency, build and deployment compatibility, and long-term sustainability.

## Technology Maturity Levels

Liora distinguishes between maturity levels to communicate actual implementation status accurately:

| Level | Meaning |
| --- | --- |
| **Production** | Implemented, maintained, and sufficiently validated for its intended use |
| **Beta** | Implemented and available for broader evaluation, with known limitations |
| **Experimental** | Under active exploration, potentially unstable, or subject to architectural changes |
| **Prototype** | A limited implementation intended to validate an idea or technical approach |
| **Planned** | Proposed but not yet implemented |
| **Deprecated** | No longer recommended or maintained |

Experimental capabilities are never presented as production-ready. Compatibility boundaries are clearly documented. Technological ambition is not confused with verified implementation.

## Mission and Philosophy: Curiosity

Curiosity is central to Liora's identity. The project exists to continuously explore, understand, experiment, and discover better ways to build technology. It values:

- Continuous learning and technical curiosity
- Independent experimentation and questioning existing assumptions
- Exploring unfamiliar technologies and approaches
- Learning through implementation and validation
- Sharing discoveries and technical knowledge
- Improving existing approaches through experimentation

This is not experimentation without direction. Curiosity leads to meaningful exploration, engineering knowledge, better implementations, and new possibilities — while maintaining technical discipline and engineering integrity.

## Open-Source Mission and Community

Liora is a free and open-source project, not a commercial product or paid service. The ecosystem remains open to contributions across different technical domains and project types:

- Application development
- Infrastructure and backend engineering
- Frontend development and UI/UX
- Documentation and knowledge management
- Developer experience and tooling
- Automation and integrations
- Performance optimization
- Security and reliability
- Research and experimental implementations
- New applications, packages, and ecosystem extensions

Contributors participate according to their interests, expertise, and ideas. Contribution standards, review requirements, licensing consistency, and architectural expectations are maintained. Not all contributions are automatically accepted, and not every experimental project becomes part of the production ecosystem.

## Architectural expectations

Liora is a Bun monorepo using workspaces. The root holds workspace configuration, documentation, and repo-wide tooling; each application lives under `apps/`.

### Current structure

```text
apps/
  bot/               WhatsApp bot package (workspace "liora")
    src/
      main.ts        startup, shutdown, signals, login, database initialization
      handler.ts     command routing and permissions
      config.ts      environment and global configuration
      lib/
        core/        socket, message, plugin-loading, and store modules
        ...          media, download, fetch, upload, owner, subcommand, call helpers
      plugins/       recursively loaded command plugins by category
      database/      runtime SQLite files; never committed
    scripts/         CI, release, badge, and installer scripts
    tests/           unit, integration, and regression tests
  website/           Astro documentation site (workspace "@liora/website")
```

### Component boundaries

- Each application under `apps/` is a separate workspace with its own dependencies, scripts, and tests.
- Changes must respect component boundaries and ownership. Repository-wide assumptions must not be derived from a single application.
- Different applications may have different runtimes, languages, dependencies, and engineering requirements.
- Experimental work must not silently affect production components.
- Existing tests, linting, type checking, and build requirements must be respected for each component.

### Bot-specific invariants

For the WhatsApp bot application (`apps/bot`):

- Preserve the entry point and responsibilities of `src/main.ts`, `src/handler.ts`, and the modules under `src/lib/core/`.
- Keep socket, message, plugin-loading, and store responsibilities separated. Do not collapse them into a single framework layer without a demonstrated need.
- Load plugins recursively from `src/plugins/` using the existing ESM contract. Preserve cleanup and reload behavior so listeners and timers do not accumulate.
- Keep the Baileys authentication database separate from the message store. Runtime files belong under `src/database/` and must not be committed.
- Respect the import aliases in `apps/bot/package.json`: `#core/*` maps to `src/lib/core/*`, and `#lib/*` maps to `src/lib/*`.
- Keep `src` independent of tests and tooling. Follow the existing dependency-cruiser boundaries.

### General principles

- Prefer the smallest change that solves the demonstrated problem. Do not introduce abstractions, features, or dependencies merely to make the codebase look larger.
- Prefer native capabilities and existing infrastructure when they provide equivalent functionality without unnecessary complexity.
- Avoid redundant dependencies, overlapping abstractions, unnecessary wrappers, and implementations that create architectural fragmentation.
- When a technology cannot be integrated safely or reliably, document the limitation instead of forcing its adoption.

## Maintainability and code quality

- Use ES modules, `async`/`await`, four-space indentation, double quotes, and semicolons, following nearby files.
- Preserve existing file headers where present and use clear, specific names. Core modules generally use concise lowercase names; plugin files use `<category>-<name>.js`.
- Read a module and its callers before changing it. Keep one logical change per branch.
- Await or return asynchronous replies and sends. Handle errors where context or recovery is possible; do not hide failures with empty or misleading catches.
- Keep public documentation, tests, and implementation synchronized when behavior or interfaces change.
- Document each component according to its actual responsibility, maturity, dependencies, and architectural boundaries.

## Security-conscious development

- Treat owner and admin identity checks as critical security code. Use server-provided sender identities and LID/phone mappings, never message text or display names as proof of identity.
- Never expose, commit, copy, or delete `.env`, authentication databases, session files, or user data. Report suspected exposure immediately.
- Validate external input and use parameterized store operations. Do not pass untrusted input to a shell; use an argument array where a process must be spawned.
- Use `safeFetch` for untrusted outbound URLs and preserve its timeout, redirect, address, and size protections.
- Remember that plugins are not sandboxed. Owner evaluation, shell, file, and call features can have host-level impact and require explicit human review.
- External upload and downloader services are trust boundaries. Do not describe them as private, encrypted, or guaranteed to retain data for a particular period without evidence.
- The WhatsApp bot is an unofficial integration. Account restriction remains possible. Do not imply guaranteed stability or permanent compatibility.

## Performance and resource discipline

- Bound memory, queues, downloads, temporary files, and background work. Stream large media to disk instead of buffering it.
- Use the existing workspace and job helpers for media work, including `runJob`, `withWorkspace`, and `saveTo` where appropriate.
- Remember that `bun:sqlite` is synchronous. Batch related writes in transactions and avoid unbounded queries.
- Load optional heavy modules on demand and clean up timers, listeners, processes, and temporary directories.
- Measure before optimizing. Report the command, environment, and result; do not invent benchmarks.

## Dependency and runtime management

- Use the Bun range in `package.json` and the bun version and lockfile recorded there. Manual and CI installation uses `bun install --frozen-lockfile`.
- The project is ESM-only. Verify library APIs against the installed package and its type declarations before using them.
- FFmpeg is required for media conversion in the bot application. Native dependencies may require platform build tools; document that requirement instead of assuming every host can install them.
- Adding, removing, or upgrading a dependency requires human approval. Do not change versions or lockfiles as part of an unrelated task.
- The installer uses Bun; the committed bun lockfile remains the reproducible development and CI reference.
- Evaluate both internal implementations and external dependencies for architectural value, compatibility, security, and long-term sustainability.

## Testing and validation

- Run the checks appropriate to the change: `bun run check`, `bun run lint`, and `bun run test` are the baseline; use the other configured checks when the affected area warrants them.
- `bun run check` is a syntax check, not a substitute for behavioral tests. Use `bun:test` unit, integration, and regression tests as appropriate.
- Use temporary directories and databases with stubbed WhatsApp interactions. Label results as simulated or live; never present a simulation as a live-account test.
- Add a regression test for a fixed bug when the behavior can be tested safely. For permissions, cover allowed and denied cases.
- Do not claim production readiness, live WhatsApp compatibility, security, or performance without supporting evidence.
- Each application under `apps/` has its own test suite. Run the tests relevant to the component you changed.

## Compatibility and reliability

- Preserve backward compatibility where practical and document breaking changes, migration steps, and rollback implications.
- Keep the socket and event listeners stable across reconnects and plugin reloads. Shutdown should drain work and clean up resources.
- Preserve the separation and permissions of the authentication and message-store databases. Do not perform migrations or destructive database operations without approval.
- CI's Bun 1.5.0 job describes configured validation, not a guarantee for every runtime or platform.
- The current bot package version is defined in `apps/bot/package.json`. Release suffixes and workflow behavior must be read from the actual configuration rather than assumed.
- Document each component's compatibility boundaries and maturity level accurately.

## Release and maintenance principles

- Keep `main` reviewable and deployable. Human approval is required for merges, pushes to `main`, tags, releases, version changes, and deployments.
- Preserve historical changelog entries. Add new user-visible changes without rewriting old records to match current behavior.
- Release automation runs the repository's configured verification and creates release artifacts according to the workflow. It does not remove the maintainer's responsibility to review the result.
- Do not invent a support window, backport commitment, compatibility promise, or maintenance guarantee.

## Human ownership and AI-assisted development

Humans own architecture, dependencies, releases, production operation, security-sensitive changes, and acceptance of risk. AI agents may investigate, propose, implement assigned changes, run isolated checks, and prepare documentation or pull requests within the task's authorization.

Agents must ask before actions with irreversible or externally visible impact, including real-account messages or calls, credential or database operations, dependency changes, production service changes, and external posts. They must stop and escalate when requirements conflict or evidence is insufficient.

Agents must understand that Liora is a multi-component monorepo. Different applications may have different runtimes, languages, dependencies, and engineering requirements. Changes must respect component boundaries and ownership. Repository-wide assumptions must not be derived from a single application. Technology adoption requires compatibility and integration assessment. Experimental work must not silently affect production components. Existing tests, linting, type checking, and build requirements must be respected. Documentation must accurately represent actual implementation status. No agent should claim verification that has not actually occurred.

Agent-specific instructions and modular references live in [AGENTS.md](AGENTS.md) and [`docs/agents/`](docs/agents/). Public contributor workflow is separate in [CONTRIBUTING.md](.github/CONTRIBUTING.md).

## Documentation ownership

- `README.md` and `docs/` contain public project and technical documentation.
- `.github/` contains GitHub-recognized community files and repository automation configuration.
- `docs/agents/` contains agent-only operational references; these are not public governance policies.
- `CHANGELOG.md` and `docs/changes/` are historical records, not current implementation references.
- `apps/website/` contains the public documentation website and its content.

Documentation changes must describe verifiable behavior, preserve useful history, avoid duplicating the charter, contributor guide, or agent references, and use consistent ecosystem-wide terminology. Do not unnecessarily duplicate identical disclaimers across every Markdown file — establish authoritative documentation and link to it where appropriate.

<p align="center">
  <a href="#top">Back to top</a>
</p>
