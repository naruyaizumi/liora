# Documentation

- Update documentation in the same pull request as the behavior it describes.
- Start with [the documentation index](../../README.md) to find the correct audience and location.
- Public project documentation belongs in `README.md`, `PROJECT.md`, and `docs/`; GitHub community files remain in `.github/`.
- Agent-only operational references remain under `docs/agents/` and are not public governance policies.
- Record user-visible changes in `CHANGELOG.md`, newest first, in US English, without rewriting historical entries.
- `docs/changes/` contains historical snapshots, not current implementation guidance.
- New environment variables go in `.env.example` with options and defaults, and must be checked against the implementation.
- Verify internal links, commands, environment variables, and code examples after moving or changing documentation.
- Do not change the bot version unless asked.
