# Coding Standards and Development Guidelines

These standards apply across the Liora monorepo. Each application under `apps/` may have component-specific conventions; follow the surrounding source style in the component you are working on.

## Coding standards

- Use ES modules, `async`/`await`, four-space indentation, double quotes, and semicolons.
- Follow nearby naming conventions: concise lowercase core module names and `<category>-<name>.js` plugin files (bot). Do not rename unrelated files during a focused change.
- Preserve existing file headers where present; use the standard header for new source files when consistent with neighboring modules.
- Comment the reason for non-obvious behavior, not the syntax.
- Follow the existing configuration formatting. `.env.example` is a documented exception and intentionally contains comments.

## Development guidelines

- Read the module and its callers before editing.
- Await or return every `m.reply` and `sendMessage` (bot); an unhandled rejection can terminate the process.
- Give network calls a timeout and downloads a size limit. Use `safeFetch` for untrusted URLs (bot).
- Convert media through the existing workspace/job helpers so concurrency and temporary files stay bounded (bot).
- Persist through the store API. Do not open the database from a plugin (bot).
- Do not add a helper that only renames a library call.
- Keep one logical change per branch and preserve unrelated work.
- Respect component boundaries. Different applications may have different runtimes, languages, dependencies, and engineering requirements.
- Evaluate technology adoption against architectural value, compatibility, security, and maintenance implications — not novelty alone.
