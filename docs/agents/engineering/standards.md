# Coding Standards and Development Guidelines

## Coding Standards

- ES modules, `async`/`await`, four-space indentation, double quotes, semicolons.
- File names are one lowercase word. Only plugin files use `<category>-<name>.js`.
- Avoid ambiguous or near-identical names such as `store/store.js`.
- Keep the existing file header (`@file`, `@module`, `@license`, `@author`).
- Comment the reason, not the syntax.
- Configuration files carry no comments or blank lines. `env.example` is the documented exception.

## Development Guidelines

- Read the module and its callers before editing.
- Await or return every `m.reply` and `sendMessage`. An unhandled rejection shuts the bot down.
- Give every network call a timeout and every download a size limit.
- Fetch untrusted URLs with `safeFetch`.
- Convert media through `runJob` so concurrency and temp files stay bounded.
- Persist through the store API. Do not open the database from a plugin.
- Do not add a helper that only renames a Baileys call.
- One logical change per branch.
