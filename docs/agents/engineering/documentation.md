# Documentation

- Update documentation in the same pull request as the behavior it describes.
- Start with [the documentation index](../../README.md) to find the correct audience and location.
- Follow the hierarchy in [PROJECT.md](../../../PROJECT.md): root identity and charter, component READMEs, developer guides, agent instructions, public website content, and historical records.
- Public project documentation belongs in `README.md`, `PROJECT.md`, and `docs/`; GitHub community files remain in `.github/`.
- Application-specific documentation lives with the application (for example, `apps/bot-rs/README.md` and `apps/website/README.md`).
- Agent-only operational references remain under `docs/agents/` and are not public governance policies.
- Record user-visible changes in `CHANGELOG.md`, newest first, in US English, without rewriting historical entries.
- `docs/changes/` contains historical snapshots only if present; it is not current implementation guidance.
- New environment variables go in the relevant `.env.example` with options and defaults, and must be checked against the implementation.
- Verify internal links, commands, environment variables, and code examples after moving or changing documentation.
- Do not change the bot version unless asked.
- Use consistent ecosystem-wide terminology. Do not describe Liora as merely a WhatsApp bot.
- Do not unnecessarily duplicate identical disclaimers or philosophy sections. Establish an authoritative document and link to it.
- Document each component according to its actual responsibility, maturity, dependencies, interfaces, tests, and architectural boundaries.
- Do not invent applications, capabilities, technologies, integrations, benchmarks, or implementation statuses that do not exist.
- Documentation-only tasks must not change application source logic, dependencies, lockfiles, runtime behavior, or CI/CD execution. Public website content and metadata changes require explicit task authorization and must not change runtime logic.
