<a id="top"></a>

# Project Charter and Engineering Standards

## Purpose

This document is the canonical project charter for Liora. It records the ecosystem's identity, engineering expectations, component boundaries, and decision boundaries. It is not a release commitment, a public governance policy, or a substitute for task-specific instructions in [AGENTS.md](AGENTS.md) and the contributor workflow in [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md).

## Identity and direction

Liora is an evolving, free and open-source technology ecosystem and shared engineering environment. It is not defined by a single application, programming language, runtime, framework, product category, or commercial service.

The ecosystem may contain independent applications and services, backend systems and frontend applications, shared libraries and packages, internal tooling, developer infrastructure and automation, web platforms and knowledge systems, integrations between technologies, research and prototypes, experimental implementations, polyglot development, and edge-oriented systems. These are possible directions for exploration, not claims that every capability is already implemented.

The current repository is a Rust-native monorepo with two applications:

- **WhatsApp Bot** (`apps/bot-rs`) — the canonical, plugin-based WhatsApp integration built with Rust and whatsapp-rust. The legacy Bun/Baileys implementation (`apps/bot`) is retained only as the current production deployment until cutover is approved.
- **Website** (`apps/website`) — a public documentation and knowledge site built with TypeScript, Astro, Notion-based build-time content ingestion, and Pagefind.

The owner, Naruya Izumi, directs the project. Contributors and AI agents perform assigned work through reviewable changes; they do not acquire release, production, security, or architectural decision authority by participating.

## Core principles

### Specialized contributions, independent components

Liora's infrastructure connects different engineering domains without forcing every contributor to understand or work on every domain. A contributor should be able to work effectively within their area of expertise without learning unrelated implementations.

Components should have:

- Separation of concerns and domain-oriented boundaries.
- Explicit ownership and responsibilities.
- Stable interfaces and documented integration contracts where they are shared.
- Minimal unnecessary coupling and clear dependency direction.
- Independent development and testing where practical.
- Shared standards without unnecessary implementation restrictions.

A frontend contributor does not need Baileys internals to work on the website. A WhatsApp integration contributor does not need to understand the website implementation. Documentation, infrastructure, security, research, and other specialists can contribute within their own domains.

### Polyglot and technology-agnostic direction

Liora does not impose one programming language or runtime across the ecosystem. Different components may use different technologies when those technologies are appropriate for their responsibilities. TypeScript and JavaScript, Rust, Go, Python, Node.js, Bun, Astro and other frontend frameworks, SQL and different database systems, and different build, package, and deployment environments are examples of possible domains, not mandatory selections or claims of existing support.

The current Bun workspace is shared repository tooling. It is not a mandatory central runtime for every future component.

### Curiosity, exploration, and evolution

Liora is driven by continuous curiosity and technical exploration. It encourages investigating new ideas, experimenting with technologies, questioning assumptions, and discovering better engineering approaches.

The ecosystem provides room for research and experimentation, new languages and runtimes, emerging frameworks and infrastructure, performance-oriented engineering, edge computing and distributed systems, new interaction models and user experiences, experimental applications and prototypes, and technical improvements that may eventually become production implementations.

Curiosity should lead to investigation; investigation should produce evidence; experimentation should have clear boundaries; adoption should be justified by engineering value; and innovation should not compromise technical integrity.

## Architectural expectations

### Current structure

```text
apps/
  bot/               WhatsApp bot workspace "liora" — unofficial integration
    src/
      main.ts        startup, shutdown, signals, login, database initialization
      handler.ts     command routing and permissions
      config.ts      environment and global configuration
      lib/           core modules and shared bot utilities
      plugins/       recursively loaded command plugins by category
      database/      runtime SQLite files; never committed
    scripts/         CI, release, badge, and installer scripts
    tests/           unit, integration, and regression tests
  website/           documentation website workspace "@liora/website"
    src/             Astro components, layouts, pages, styles, and Notion integration
    tests/           website tests
```

The root `Cargo.toml` is the canonical workspace for the Rust bot (`apps/bot-rs`); `cargo test`/`clippy`/`fmt` run from the root. The root `package.json`/`bun.lock` remain only for the legacy Bun app and the website.

### Component boundaries

- Each application under `apps/` is a separate workspace with its own dependencies, scripts, and tests.
- Changes must respect component boundaries and ownership. Repository-wide assumptions must not be derived from a single application.
- Different applications may use different runtimes, languages, dependencies, and engineering requirements.
- Experimental work must not silently affect stable or production components.
- Existing component tests, linting, type checking, and build requirements must be respected.
- A contributor working on one application should not be forced to build, install, or test unrelated applications unless a genuine dependency requires it.
- Shared components should be introduced only when there is a meaningful engineering reason. Do not create artificial abstractions or shared packages simply to make the architecture appear more sophisticated.

### Current integration contracts

The bot exposes internal module contracts documented in [docs/PLUGINS.md](docs/PLUGINS.md) and [docs/API.md](docs/API.md). These are implementation details, not a public HTTP API or stable SDK. The website integrates with Notion at build time and generates static routes and a Pagefind index. There is no current dependency between the bot and the website.

Future cross-component interfaces must be documented with their owners, dependency direction, compatibility expectations, and integration impact.

### Current CI boundary

The current `.github/workflows/ci.yml` primarily runs bot-focused static checks, tests, formatting, dependency analysis, and repository-wide security or workflow checks. The website has a separate `.github/workflows/website.yml` with path-scoped triggers and website check, test, and build jobs. Root scripts currently delegate several checks to the bot workspace.

This is a current tooling limitation, not a claim that every component already has independent CI. Component-level CI for future components must be defined explicitly and should be reviewed separately from repository-wide checks. Changing CI behavior is outside a documentation-only task.

## Engineering philosophy

### Production quality and experimental innovation

Production-oriented development emphasizes reliability, performance, resource efficiency, security, maintainability, observability, scalability where justified, developer experience, user experience and accessibility, and clear operational boundaries.

Experimental development emphasizes technical exploration, reproducible experiments, compatibility investigations, benchmarking and validation, transparent limitations, and clear separation from stable implementations.

Do not force every experiment into production standards prematurely. Equally, do not use the word experimental to excuse poor engineering practices. The maturity of each component determines the requirements that apply to it.

### Technology maturity

| Level | Meaning |
| --- | --- |
| Production | Established and maintained for production use, with appropriate validation |
| Beta | Functional but still undergoing validation, with known limitations |
| Experimental | Actively exploring an approach or technology |
| Prototype | Early proof of concept intended to validate an idea or technical approach |
| Planned | Proposed but not yet implemented |
| Deprecated | No longer recommended or maintained |

Never describe an experimental, planned, or unverified feature as production-ready. Technological ambition is not verified implementation.

### Technology adoption principles

Every meaningful adoption should consider:

1. Technical suitability and actual use cases.
2. Runtime, API, and language compatibility.
3. Dependency conflicts and ecosystem compatibility.
4. Performance and resource consumption.
5. Security and maintenance implications.
6. Build, testing, and deployment compatibility.
7. Developer experience and contribution accessibility.
8. Long-term sustainability and migration complexity.
9. Integration with existing components.
10. Whether the technology provides a meaningful improvement.

Prefer interoperability over uniformity and appropriate technology over adoption for its own sake. Prefer native capabilities and existing infrastructure when they provide equivalent functionality without unnecessary complexity. Avoid redundant dependencies, overlapping abstractions, unnecessary wrappers, and architectural fragmentation. When a technology cannot be integrated safely or reliably, document the limitation instead of forcing adoption.

## Component documentation requirements

For every significant component, its documentation should identify where applicable:

- Purpose, domain, and responsibility.
- Supported technologies and dependencies.
- Public or internal interfaces and integration points.
- Development, build, and test commands.
- Testing strategy and validation scope.
- Maturity, compatibility boundaries, and limitations.
- Contribution entry point and required expertise.

Component documentation should not repeat the entire ecosystem philosophy. Link to this charter or the root documentation for shared principles.

## Maintainability and code quality

- Follow the surrounding component's language, runtime, formatting, naming, error handling, and test conventions.
- The current bot uses TypeScript ES modules, `async`/`await`, four-space indentation, double quotes, and semicolons. These are component conventions, not a mandate for unrelated future components.
- Preserve existing file headers where present and use clear, specific names.
- Read a module and its callers before changing it. Keep one logical change per branch.
- Await or return asynchronous operations where required by the component. Handle errors where context or recovery is possible; do not hide failures with empty or misleading catches.
- Keep public documentation, tests, and implementation synchronized when behavior or interfaces change.
- Prefer the smallest change that solves the demonstrated problem. Do not introduce abstractions, features, or dependencies merely to make the codebase look larger.

## Security-conscious development

- Treat owner and admin identity checks in the bot as critical security code. Use server-provided sender identities and LID/phone mappings, never message text or display names as proof of identity.
- Never expose, commit, copy, or delete `.env`, authentication databases, session files, or user data. Report suspected exposure immediately.
- Validate external input and use parameterized store operations. Do not pass untrusted input to a shell; use an argument array where a process must be spawned.
- Use `safeFetch` for untrusted outbound URLs in the bot and preserve its timeout, redirect, address, and size protections.
- Remember that bot plugins are not sandboxed. Owner evaluation, shell, file, and call features can have host-level impact and require explicit human review.
- External upload and downloader services are trust boundaries. Do not describe them as private, encrypted, or guaranteed to retain data for a particular period without evidence.
- The WhatsApp bot is an unofficial integration. Account restriction remains possible. Do not imply guaranteed stability, permanent compatibility, or official affiliation with WhatsApp or Meta. See [README.md#disclaimer](README.md#disclaimer) and [.github/SECURITY.md](.github/SECURITY.md).

## Performance and resource discipline

- Bound memory, queues, downloads, temporary files, and background work where those resources are used. Stream large media to disk instead of buffering it in the bot.
- Use the existing bot workspace and job helpers for media work, including `runJob`, `withWorkspace`, and `saveTo` where appropriate.
- Remember that `bun:sqlite` is synchronous in the bot. Batch related writes in transactions and avoid unbounded queries.
- Load optional heavy modules on demand and clean up timers, listeners, processes, and temporary directories.
- Measure before optimizing. Report the command, environment, and result; do not invent benchmarks.

## Dependency and runtime management

- For the Rust bot, use the root Cargo workspace (`cargo build/test/clippy/fmt`). For the legacy Bun app and the website, use `bun install --frozen-lockfile` with the committed `bun.lock`.
- The current bot and website packages use ES modules. Verify library APIs against the installed package and its type declarations before using them.
- FFmpeg is required for bot media conversion. Native dependencies may require platform build tools; document that requirement instead of assuming every host can install them.
- Adding, removing, or upgrading a dependency requires human approval. Do not change versions or lockfiles as part of an unrelated task.
- Future components may use other runtimes, languages, package managers, or lockfiles when their requirements justify it and the change is approved. Do not silently impose the current Bun workspace on unrelated components.
- The installer uses Bun for the current bot; the committed bun lockfile remains the reproducible development and CI reference for the current workspaces.

## Testing and validation

- Run the checks appropriate to the component and change. Current bot baseline commands are `bun run --filter liora check`, `bun run --filter liora lint`, and `bun run --filter liora test`.
- Current website commands are `bun run --filter @liora/website check`, `bun run --filter @liora/website test`, and `bun run --filter @liora/website build`.
- `bun run check` is a syntax check, not a substitute for behavioral tests. Use the component's unit, integration, regression, or other appropriate tests.
- Use temporary directories and databases with stubbed WhatsApp interactions for bot tests. Label results as simulated or live; never present a simulation as a live-account test.
- Add a regression test for a fixed bug when the behavior can be tested safely. For permissions, cover allowed and denied cases.
- Do not claim production readiness, live WhatsApp compatibility, security, performance, or cross-component compatibility without supporting evidence.
- Distinguish component-level checks from repository-wide checks in validation reports and CI documentation.

## Compatibility and reliability

- Preserve backward compatibility where practical and document breaking changes, migration steps, and rollback implications.
- Keep the bot socket and event listeners stable across reconnects and plugin reloads. Shutdown should drain work and clean up resources.
- Preserve the separation and permissions of the bot authentication and message-store databases. Do not perform migrations or destructive database operations without approval.
- CI's Bun 1.5.0 job describes configured validation, not a guarantee for every runtime or platform.
- The current bot package version is defined in `apps/bot/package.json`. Release suffixes and workflow behavior must be read from the actual configuration rather than assumed.
- Document each component's compatibility boundaries and maturity level accurately.

## Release and maintenance principles

- Keep `main` reviewable and deployable. Human approval is required for merges, pushes to `main`, tags, releases, version changes, and deployments.
- Preserve historical changelog entries. Add new user-visible changes without rewriting old records to match current behavior.
- Release automation runs the repository's configured verification and creates release artifacts according to the workflow. It does not remove the maintainer's responsibility to review the result.
- Do not invent a support window, backport commitment, compatibility promise, maintenance guarantee, or ecosystem-wide release policy.

## Human ownership and AI-assisted development

Humans own architecture, dependencies, releases, production operation, security-sensitive changes, and acceptance of risk. AI agents may investigate, propose, implement assigned changes, run isolated checks, and prepare documentation or pull requests within the task's authorization.

AI assistance, authorization, and ownership are distinct. An agent's ability to edit or propose a change does not authorize merging, deployment, dependency changes, real-account interactions, or external posts.

Agents must ask before actions with irreversible or externally visible impact, including real-account messages or calls, credential or database operations, dependency changes, production service changes, and external posts. They must stop and escalate when requirements conflict or evidence is insufficient.

Agents must respect component boundaries and the relevant instructions for the domain they modify. They must inspect actual repository implementations and installed APIs instead of inventing interfaces or assuming compatibility. They must not claim that a command, test, workflow, or integration succeeded unless it was actually executed and verified.

Agent-specific instructions and modular references live in [AGENTS.md](AGENTS.md) and [`docs/agents/`](docs/agents/). Public contributor workflow is separate in [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md).

## Documentation ownership and hierarchy

- **Root documentation:** `README.md` explains identity, scope, current components, and navigation. `PROJECT.md` is the canonical charter for engineering principles and decision boundaries.
- **Component documentation:** `apps/bot/README.md` and `apps/website/README.md` explain individual applications, their technologies, commands, interfaces, tests, maturity, limitations, and contribution entry points.
- **Developer documentation:** `.github/CONTRIBUTING.md` and `docs/` provide practical setup, development, testing, technical reference, and contribution instructions organized around actual responsibilities.
- **Agent instructions:** `AGENTS.md` and `docs/agents/` define repository-wide rules and component-specific boundaries for AI-assisted work. They are operational references, not public governance policies.
- **Website content:** `apps/website/` contains the public documentation website and its content. Public pages should link to authoritative repository documentation rather than duplicate it.
- **Historical records:** `CHANGELOG.md` and, if present, `docs/changes/` are historical records, not current implementation references.

Documentation changes must describe verifiable behavior, preserve useful history, avoid duplicating the charter, contributor guide, component guides, or agent references, and use consistent ecosystem-wide terminology. Do not unnecessarily duplicate identical disclaimers across every file; establish authoritative documentation and link to it where appropriate.

<p align="center">
  <a href="#top">Back to top</a>
</p>
