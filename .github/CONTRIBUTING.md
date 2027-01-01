<a id="top"></a>

# Contributing to Liora



Thank you for contributing. Liora is a free and open-source technology ecosystem organized as a monorepo. Contributions are welcome across all technical domains — not restricted to any single application.

This guide covers the repository's development and pull-request workflow. Project direction is in [PROJECT.md](../PROJECT.md); technical installation, plugin, and internal API references are in [the documentation index](../docs/README.md).

## Code of Conduct

Participation is governed by the [Code of Conduct](CODE_OF_CONDUCT.md). Be respectful, constructive, and careful with other people's private information.

Report conduct concerns to [liora.bot.official@gmail.com](mailto:liora.bot.official@gmail.com). Do not use public issues for private reports.

## Getting started

### Prerequisites

- Git.
- Bun `>=1.5.0`, matching `engines` and the `packageManager` field in `package.json`.
- FFmpeg for bot media conversion and related tests.
- Native build tools if a dependency requires them.
- JavaScript/TypeScript ES module basics. WhatsApp/Baileys basics for bot-related work.

CI uses Ubuntu with Bun 1.5.0. Other platforms and Bun releases are not verified by that job.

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

### Install dependencies

```bash
bun install --frozen-lockfile
```

The committed `bun.lock` is the canonical lockfile. Do not add another package manager's lockfile or change dependency versions as part of an unrelated change.

### Configure and run

For the WhatsApp bot:

```bash
cp .env.example .env
```

Edit `.env`, then start with the environment file loaded:

```bash
bun apps/bot/src/main.ts
```

Run `bun apps/bot/src/main.ts` from the repository root — Bun loads `.env` from the working directory automatically. Alternatively, export the variables or configure a service manager to load them. See [INSTALLATION.md](../docs/INSTALLATION.md) for pairing and service operation.

For the website:

```bash
cp apps/website/.env.example apps/website/.env
# Edit apps/website/.env with your Notion credentials
bun run --filter @liora/website dev
```

See [apps/website/README.md](../apps/website/README.md) for website development details.

### Project structure

```text
apps/
├── bot/              # WhatsApp bot application
│   ├── src/
│   │   ├── main.ts   # Startup, socket, databases, and shutdown
│   │   ├── handler.ts # Command routing and permissions
│   │   ├── config.ts  # Environment configuration and global helpers
│   │   ├── lib/       # Core modules and shared utilities
│   │   └── plugins/   # Recursively loaded command plugins
│   ├── scripts/       # CI, release, badge, and installer scripts
│   └── tests/         # Unit, integration, and regression tests
└── website/          # Astro documentation website
    ├── src/
    ├── tests/
    └── ...
```

`apps/bot/src/database/` contains runtime SQLite files and is not tracked source code. Never commit it, `.env`, or other credentials.

Liora is an open-ended ecosystem. New applications, packages, and tooling can be added under `apps/` or other appropriate locations as the project evolves. Each addition should demonstrate architectural value and integrate cleanly with the existing ecosystem.

## Contribution areas

Liora welcomes contributions across different technical domains:

- **Application development** — new apps, services, or features
- **Infrastructure and backend engineering** — APIs, databases, deployment
- **Frontend development and UI/UX** — interfaces, design, accessibility
- **Documentation and knowledge management** — guides, wikis, API references
- **Developer experience and tooling** — CLIs, build systems, automation
- **Automation and integrations** — CI/CD, scripts, third-party integrations
- **Performance optimization** — profiling, caching, resource management
- **Security and reliability** — audits, hardening, testing
- **Research and experimental implementations** — prototypes, evaluations
- **New applications, packages, and ecosystem extensions**

Contributors participate according to their interests, expertise, and ideas. Not all contributions are automatically accepted, and not every experimental project becomes part of the production ecosystem. Contribution standards, review requirements, and licensing consistency are maintained.

## Contribution workflow

1. Check existing issues and choose one logical change.
2. Read the affected source, tests, and documentation before editing.
3. Make the smallest change that addresses the problem.
4. Add or update regression coverage when the behavior can be tested safely.
5. Update documentation in the same change when behavior or interfaces change.
6. Run the relevant validation and inspect the complete diff.
7. Push your task branch and open a pull request with actual validation results.

Do not revert or reformat unrelated work. Stage files explicitly rather than using `git add .` when generated files or local artifacts are present.

## Coding and formatting

Follow the surrounding source style: ES modules, `async`/`await`, four-space indentation, double quotes, and semicolons. Preserve existing file headers where present and keep names specific.

Use the repository's Prettier configuration for changed files:

```bash
bun x prettier --write <changed-files>
bun x prettier --check <changed-files>
```

Avoid running a repository-wide formatter as part of a focused change because it can modify unrelated files. CI checks formatting for changed files using `apps/bot/scripts/ci/format.sh`.

## Commit guidelines

Use [Conventional Commits](https://www.conventionalcommits.org/) with a concise subject:

```text
<type>(<scope>): <subject>
```

Common types include `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, and `chore`. Use a scope only when it is useful. Include a body or footer for breaking changes, migration notes, or issue references when needed.

Before committing, check `git status` and the staged diff. Confirm that no `.env`, database, session, log, coverage, or temporary file is staged.

## Pull request process

1. Push the task branch to your fork.
2. Open a pull request against `main` using [.github/PULL_REQUEST_TEMPLATE.md](PULL_REQUEST_TEMPLATE.md).
3. Link related issues with `Closes #<number>` when applicable.
4. List the exact commands and results you actually ran. Mark unrun or live checks explicitly.
5. Respond to review feedback with focused commits and update the documentation if needed.

A maintainer reviews and merges the change. Do not claim that a maintainer review, live test, benchmark, or production deployment occurred unless it actually did.

## Testing

Tests use Bun's built-in test runner (`bun:test`). The bot application organizes tests as:

- `apps/bot/tests/unit`
- `apps/bot/tests/integration`
- `apps/bot/tests/regression`

The website has its own tests under `apps/website/tests/`.

Run the baseline checks from the repository root:

```bash
bun run check
bun run lint
bun run test
```

Useful focused commands include:

```bash
bun run test:unit
bun run test:integration
bun run test:regression
bun run coverage
bun run knip
bun run deps:check
```

For the website:

```bash
bun run --filter @liora/website test
bun run --filter @liora/website check
```

`bun run check` validates script syntax only. Use temporary directories and databases with stubbed WhatsApp interactions. Do not test against live `apps/bot/src/database/` files. Live testing on a real account requires maintainer approval and should use a spare account.

For media changes, run the relevant real FFmpeg test when available and report whether it was executed. For network or upload changes, distinguish simulated tests from tests against third-party services.

## Documentation

- Public project documentation belongs in `README.md`, `PROJECT.md`, and `docs/`.
- Technical guides belong in `docs/`, not in `.github/`.
- GitHub-recognized community files remain in `.github/`.
- Agent-only operational references remain under `docs/agents/`.
- Application-specific documentation lives with the application (e.g., `apps/website/README.md`).
- `CHANGELOG.md` and `docs/changes/` are historical records; do not rewrite old entries to match current behavior.
- Update affected links when files move and verify commands, environment variables, and code examples against the implementation.
- Use consistent ecosystem-wide terminology. Do not describe Liora as merely a WhatsApp bot.

Run the documentation link check described in the final validation report for your change, and use Markdown formatting consistent with the surrounding documents.

## Questions and security reports

Use [GitHub Issues](https://github.com/naruyaizumi/liora/issues) for bugs and feature discussions. Use the [issue templates](../.github/ISSUE_TEMPLATE/) when available.

Report vulnerabilities privately through [SECURITY.md](SECURITY.md). Do not include credentials, session data, or private messages in an issue.

## License

By contributing, you agree that your contributions will be licensed under the [Apache License 2.0](../LICENSE). You retain copyright to your contributions.

<p align="center">
  <a href="#top">Back to top</a>
</p>
