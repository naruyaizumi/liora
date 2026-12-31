# Coding Standards and Development Guidelines

## Coding standards

- Use ES modules, `async`/`await`, four-space indentation, double quotes, and semicolons.
- Follow nearby naming conventions: concise lowercase core module names and `<category>-<name>.js` plugin files. Do not rename unrelated files during a focused change.
- Preserve existing file headers where present; use the standard header for new source files when consistent with neighboring modules.
- Comment the reason for non-obvious behavior, not the syntax.
- Follow the existing configuration formatting. `.env.example` is a documented exception and intentionally contains comments.

## Development guidelines

- Read the module and its callers before editing.
- Await or return every `m.reply` and `sendMessage`; an unhandled rejection can terminate the process.
- Give network calls a timeout and downloads a size limit. Use `safeFetch` for untrusted URLs.
- Convert media through the existing workspace/job helpers so concurrency and temporary files stay bounded.
- Persist through the store API. Do not open the database from a plugin.
- Do not add a helper that only renames a Baileys call.
- Keep one logical change per branch and preserve unrelated work.
