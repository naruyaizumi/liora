# Testing and Validation

The repository has no automated test suite or linter yet. Do not imply that it does.

## Required for Every Change

```bash
find src -name '*.js' -print0 | xargs -0 -n1 node --check
```

`node --check` validates syntax only. Also import or execute the changed code.

## Required by Change Type

| Change | Evidence |
| --- | --- |
| Bug fix | A reproduction that fails before and passes after |
| Store or schema | Upgrade from an old database without data loss |
| Events, handler, lifecycle | No duplicate listeners after reload; clean `SIGTERM` |
| Permissions | Both allowed and denied cases |
| Media or upload | Real FFmpeg run and size-limit case |
| Dependency | Clean install and boot |

## Rules

- Use a throwaway directory and database. Never test against the live `src/database/`.
- Simulate WhatsApp with a stubbed socket, and keep Baileys itself real.
- Label every result as simulated or live.
- Live tests on a real number need human approval. Use a spare number.

Proposed improvement: add a `test/` folder using `node:test`.
