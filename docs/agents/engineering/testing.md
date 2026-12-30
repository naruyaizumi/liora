# Testing and Validation

Tests use Vitest (`tests/unit`, `tests/integration`, `tests/regression`). Lint uses ESLint.

## Required for Every Change

```bash
pnpm check
pnpm lint
pnpm test
```

`pnpm check` validates syntax only. Every fixed bug gets a test in `tests/regression`.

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
