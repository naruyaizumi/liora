<a id="top"></a>

# Contributing to Liora

Thank you for contributing. Liora is a free and open-source technology ecosystem and shared engineering environment. Contributions are welcome across technical domains and are not restricted to one language, framework, runtime, or application.

This guide covers the repository's development and pull-request workflow. Project direction is in [PROJECT.md](../PROJECT.md); component entry points are in [apps/bot/README.md](../apps/bot/README.md) and [apps/website/README.md](../apps/website/README.md); technical references are indexed in [the documentation index](../docs/README.md).

## Code of Conduct

Participation is governed by the [Code of Conduct](CODE_OF_CONDUCT.md). Be respectful, constructive, and careful with other people's private information.

Report conduct concerns to [liora.bot.official@gmail.com](mailto:liora.bot.official@gmail.com). Do not use public issues for private reports.

## Choose your contribution path

You do not need to understand or maintain the entire ecosystem before contributing. Start with the component and domain that match your expertise.

| Specialization | Expected responsibility | Start here | Not required |
| --- | --- | --- | --- |
| Frontend | UI, UX, accessibility, web applications | [apps/website/README.md](../apps/website/README.md), [Development](#development-setup) | Baileys internals |
| Backend / application development | APIs, services, business logic | The relevant component README | Every frontend framework |
| WhatsApp integration | Messaging lifecycle and protocol integration | [apps/bot/README.md](../apps/bot/README.md), [docs/PLUGINS.md](../docs/PLUGINS.md) | Website implementation |
| Rust, Go, Python, or another language | A component or integration that genuinely uses that language | The relevant component documentation and an approved design discussion | The entire TypeScript application |
| Documentation | Technical writing, developer guides, and knowledge management | [docs/README.md](../docs/README.md) | Internal runtime implementation |
| Infrastructure / DevOps | Build, CI/CD, deployment, observability | [docs/INSTALLATION.md](../docs/INSTALLATION.md), [.github/workflows](../.github/workflows) | Every application's business logic |
| Security | Security reviews and vulnerability analysis | [.github/SECURITY.md](SECURITY.md), [docs/agents/engineering/security.md](../docs/agents/engineering/security.md) | Full ownership of every component |
| Research / experimentation | Prototypes, compatibility investigations, benchmarks | [PROJECT.md](../PROJECT.md) and the proposed component's documentation | Production ownership of unrelated components |

Shared standards preserve interoperability, security, review quality, and clear ownership. They do not require a uniform implementation stack.

## Getting started

### Prerequisites

Requirements depend on the component you choose:

- Git for cloning and updating the repository.
- Rust `>=1.95` for the canonical bot (`apps/bot-rs`; build/test from the root Cargo workspace). Bun `>=1.5.0` only for the legacy `apps/bot` production app and the website workspace.
- FFmpeg only for bot media conversion and related tests.
- Native build tools if a dependency requires them.
- Notion credentials only when building website content that requires Notion ingestion.
- JavaScript/TypeScript ES module basics for the current workspaces, or the language and runtime documented by another component.
- WhatsApp/whatsapp-rust basics only for bot-related work; Baileys knowledge applies only to the legacy `apps/bot`.

The official bot CI (`rust.yml`) uses Ubuntu with the Rust toolchain. `ci.yml` runs legacy Bun 1.5.0 checks only while `apps/bot` remains the production deployment; the website has a separate workflow.

### Fork and clone

1. Fork the repository on GitHub.
2. Clone your fork and add the upstream remote:

    ```bash
    git clone https://github.com/YOUR-USERNAME/liora.git
    cd liora
    git remote add upstream https://github.com/naruyaizumi/liora.git
    ```

3. Create a task branch from the current upstream `main`:

    ```bash
    git fetch upstream
    git checkout -b your-task-branch upstream/main
    ```

AI agents working in the provided development environment should follow the branch and delivery instructions in [AGENTS.md](../AGENTS.md) instead of pushing directly to `main`.

## Development setup

### Install current workspace dependencies

For the canonical Rust bot, no dependency installation step is needed beyond the Rust toolchain; build and test from the repository root:

```bash
cargo test
cargo clippy --all-targets -- -D warnings
cargo fmt --check
```

For the legacy Bun app and the website workspace:

```bash
bun install --frozen-lockfile
```

The committed `bun.lock` is the canonical lockfile for those workspaces. Do not add another package manager's lockfile or change dependency versions as part of an unrelated change.

### Configure and run by component

#### Website

```bash
cp apps/website/.env.example apps/website/.env
# Edit apps/website/.env if Notion ingestion is required
bun run --filter @liora/website dev
```

Useful website commands:

```bash
bun run --filter @liora/website check
bun run --filter @liora/website test
bun run --filter @liora/website build
bun run --filter @liora/website preview
```

See [apps/website/README.md](../apps/website/README.md) for Notion, search, build, and deployment details.

#### WhatsApp bot

```bash
cp .env.example .env
# Edit .env with your configuration
bun apps/bot/src/main.ts
```

Run `bun apps/bot/src/main.ts` from the repository root so Bun loads the root `.env` automatically. Alternatively, export the variables or configure a service manager to load them. See [docs/INSTALLATION.md](../docs/INSTALLATION.md) for pairing, installation, and service operation.

### Project structure

```text
apps/
├── bot/              # Unofficial WhatsApp bot component
│   ├── src/
│   │   ├── main.ts   # Startup, socket, databases, and shutdown
│   │   ├── handler.ts # Command routing and permissions
│   │   ├── config.ts  # Environment configuration and global helpers
│   │   ├── lib/       # Core modules and shared bot utilities
│   │   └── plugins/   # Recursively loaded command plugins
│   ├── scripts/       # CI, release, badge, and installer scripts
│   └── tests/         # Unit, integration, and regression tests
└── website/          # Astro documentation website component
    ├── src/
    ├── tests/
    └── ...
```

`apps/bot/src/database/` contains runtime SQLite files and is not tracked source code. Never commit it, `.env`, or other credentials.

Liora is an open-ended ecosystem. New applications, packages, and tooling may be added when they demonstrate architectural value and integrate cleanly with existing components. Their documentation must define their own boundaries, commands, tests, dependencies, maturity, and contribution entry point.

## Contribution areas

Liora welcomes contributions across different technical domains:

- Application development and backend engineering.
- Frontend development and UI/UX.
- Infrastructure and DevOps.
- Libraries and shared packages.
- New programming languages and runtime integrations.
- Performance optimization.
- Security and reliability.
- Developer experience, tooling, and automation.
- Documentation and knowledge sharing.
- Research, prototypes, and experimental technologies.
- New applications, packages, and ecosystem extensions.

Contributors participate according to their interests, expertise, and ideas. Not all contributions are automatically accepted, and not every experimental project becomes part of the production ecosystem. Contribution standards, review requirements, licensing consistency, and architectural expectations are maintained.

## Contribution workflow

1. Check existing issues and choose one logical change within a component or a clearly documented integration boundary.
2. Read the affected source, tests, component documentation, and relevant shared standards before editing.
3. Make the smallest change that addresses the problem.
4. Add or update regression coverage when the behavior can be tested safely.
5. Update documentation in the same change when behavior or interfaces change.
6. Run only the relevant component checks and any repository-wide checks genuinely required by the change.
7. Inspect the complete diff and push your task branch with actual validation results.
8. Open a pull request that identifies component boundaries and integration impact.

Do not revert or reformat unrelated work. Stage files explicitly rather than using `git add .` when generated files or local artifacts are present.

## Coding and formatting

Follow the surrounding component's source style. The current bot uses ES modules, `async`/`await`, four-space indentation, double quotes, and semicolons; the website follows its own Astro and TypeScript conventions. Do not impose one component's syntax or runtime requirements on an unrelated component.

Use the repository's Prettier configuration for changed files when applicable:

```bash
bun x prettier --write <changed-files>
bun x prettier --check <changed-files>
```

Avoid running a repository-wide formatter as part of a focused change because it can modify unrelated files. CI checks formatting for changed files using `apps/bot/scripts/ci/format.sh` for the current bot workflow.

## Commit guidelines

Use [Conventional Commits](https://www.conventionalcommits.org/) with a concise subject:

```text
<type>(<scope>): <subject>
```

Common types include `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, and `chore`. Use a scope only when it is useful. Include a body or footer for breaking changes, migration notes, integration impact, or issue references when needed.

Before committing, check `git status` and the staged diff. Confirm that no `.env`, database, session, log, coverage, or temporary file is staged.

## Pull request process

1. Push the task branch to your fork.
2. Open a pull request against `main` using [.github/PULL_REQUEST_TEMPLATE.md](PULL_REQUEST_TEMPLATE.md).
3. Link related issues with `Closes #<number>` when applicable.
4. Identify the affected component and any integration impact.
5. List the exact commands and results you actually ran. Mark unrun, simulated, or live checks explicitly.
6. Respond to review feedback with focused commits and update the documentation if needed.

A maintainer reviews and merges the change. Do not claim that a maintainer review, live test, benchmark, production deployment, or unrelated component check occurred unless it actually did.

## Testing

Run tests for the component you changed. Unrelated applications are not mandatory development or test prerequisites unless a genuine dependency requires them.

### Bot

Tests use Bun's built-in test runner (`bun:test`) and are organized as:

- `apps/bot/tests/unit`
- `apps/bot/tests/integration`
- `apps/bot/tests/regression`

```bash
bun run --filter liora check
bun run --filter liora lint
bun run --filter liora test
bun run --filter liora test:unit
bun run --filter liora test:integration
bun run --filter liora test:regression
bun run --filter liora coverage
```

`bun run check` validates script syntax only. Use temporary directories and databases with stubbed WhatsApp interactions. Do not test against live `apps/bot/src/database/` files. Live testing on a real account requires maintainer approval and should use a spare account.

For media changes, run the relevant real FFmpeg test when available and report whether it was executed. For network or upload changes, distinguish simulated tests from tests against third-party services.

### Website

```bash
bun run --filter @liora/website check
bun run --filter @liora/website test
bun run --filter @liora/website build
```

Website tests use mock Notion responses and do not require production API credentials for routine testing.

### Current CI scope

The root `.github/workflows/ci.yml` primarily validates the bot and repository-wide concerns. The website has a separate `.github/workflows/website.yml` with path-scoped triggers. Do not describe these as comprehensive component-level CI for every possible future component. Report exactly which jobs and commands you ran.

## Documentation

- **Root:** `README.md` and `PROJECT.md` define ecosystem identity, scope, principles, and decision boundaries.
- **Components:** application READMEs define individual responsibilities, technologies, commands, interfaces, tests, maturity, limitations, and contribution entry points.
- **Developer guides:** `docs/` contains technical references and practical guides; GitHub-recognized community files remain in `.github/`.
- **Agent instructions:** `docs/agents/` contains operational references for AI-assisted work, not public governance policies.
- **Website:** `apps/website/` contains public content and should link to authoritative documentation rather than duplicate it.
- `CHANGELOG.md` and, if present, `docs/changes/` are historical records; do not rewrite old entries to match current behavior.
- Update affected links when files move and verify commands, environment variables, and code examples against the implementation.
- Use consistent ecosystem-wide terminology. Do not describe Liora as merely a WhatsApp bot or claim planned capabilities already exist.

Run the documentation link check described in the final validation report for your change, and use Markdown formatting consistent with the surrounding documents.

## Questions and security reports

Use [GitHub Issues](https://github.com/naruyaizumi/liora/issues) for bugs and feature discussions. Use the [issue templates](../.github/ISSUE_TEMPLATE/) when available.

Report vulnerabilities privately through [SECURITY.md](SECURITY.md). Do not include credentials, session data, or private messages in an issue.

## License

By contributing, you agree that your contributions will be licensed under the [Apache License 2.0](../LICENSE). You retain copyright to your contributions.

<p align="center">
  <a href="#top">Back to top</a>
</p>
