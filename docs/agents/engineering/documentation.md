# Documentation

- Update documentation in the same pull request as the behavior it describes.
- Start with [the documentation index](../../README.md) to find the correct audience and location.
- Public project documentation belongs in `README.md`, `PROJECT.md`, and `docs/`; GitHub community files remain in `.github/`.
- Agent-only operational references remain under `docs/agents/` and are not public governance policies.
- Application-specific documentation lives with the application (e.g., `apps/website/README.md`).
- Record user-visible changes in `CHANGELOG.md`, newest first, in US English, without rewriting historical entries.
- `docs/changes/` contains historical snapshots, not current implementation guidance.
- New environment variables go in `.env.example` (or the relevant app's `.env.example`) with options and defaults, and must be checked against the implementation.
- Verify internal links, commands, environment variables, and code examples after moving or changing documentation.
- Do not change the bot version unless asked.
- Use consistent ecosystem-wide terminology. Do not describe Liora as merely a WhatsApp bot.
- Do not unnecessarily duplicate identical disclaimers across every Markdown file. Establish authoritative documentation and link to it where appropriate.
- Document each component according to its actual responsibility, maturity, dependencies, and architectural boundaries.
- Do not invent applications, capabilities, technologies, integrations, or implementation statuses that do not exist.
