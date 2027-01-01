# Coding Standards and Development Guidelines

These standards apply across the Liora monorepo, but syntax, runtime, formatting, and testing conventions belong to each component. Follow the surrounding source style in the component you are changing.

## Coding standards

- Use the component's language, module system, runtime, async patterns, indentation, quoting, semicolon, and naming conventions.
- The current bot uses TypeScript ES modules, `async`/`await`, four-space indentation, double quotes, and semicolons. These are bot conventions, not a mandate for unrelated future components.
- Preserve existing file headers where present and use clear, specific names. Do not rename unrelated files during a focused change.
- Comment the reason for non-obvious behavior, not the syntax.
- Follow the existing configuration formatting. `.env.example` files are documented exceptions and may intentionally contain comments.

## Development guidelines

- Read the module, its callers, and its component documentation before editing.
- Await or return asynchronous operations where required by the component. In the bot, an unhandled reply rejection can terminate the process.
- Give network calls a timeout and downloads a size limit. Use the bot's `safeFetch` for untrusted URLs.
- Convert bot media through the existing workspace/job helpers so concurrency and temporary files stay bounded.
- Persist bot data through the store API. Do not open the database from a plugin.
- Do not add a helper that only renames a library call.
- Keep one logical change per branch and preserve unrelated work.
- Respect component boundaries and clear dependency direction. Do not make repository-wide assumptions from one application.
- Evaluate technology adoption for architectural value, compatibility, security, maintenance, and meaningful improvement — not novelty alone.
- Do not introduce a shared package or abstraction without a demonstrated engineering reason.
