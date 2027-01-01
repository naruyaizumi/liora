# Testing and Validation

Tests use Bun's built-in test runner (`bun:test`). Each application under `apps/` organizes its own tests. Lint uses ESLint.

## Baseline for code changes

```bash
bun run check
bun run lint
bun run test
```

`bun run check` validates syntax only. Add a regression test for a fixed bug when the behavior can be tested safely, in the most appropriate suite.

For the website application:

```bash
bun run --filter @liora/website test
bun run --filter @liora/website check
```

## Required by change type

| Change | Evidence |
| --- | --- |
| Bug fix | A reproduction that fails before and passes after, when feasible. |
| Store or schema | Upgrade from an old database without data loss. |
| Events, handler, or lifecycle | No duplicate listeners after reload; clean `SIGTERM`. |
| Permissions | Both allowed and denied cases. |
| Media or upload | Relevant real FFmpeg or third-party test when feasible, clearly labeled. |
| Dependency | Clean install and boot when authorized. |
| Documentation | Link, command, environment-variable, and example checks described in the task. |

## Rules

- Use a throwaway directory and database. Never test against live `apps/bot/src/database/` files.
- Simulate WhatsApp with a stubbed socket while keeping the real Baileys package where the tests require it.
- Label every result as simulated or live.
- Live tests on a real number need human approval. Use a spare number.
- Do not claim a check passed unless you executed it and observed its result.
- Each application has its own test suite. Run the tests relevant to the component you changed.
- Do not present experimental capabilities as production-ready. Distinguish maturity levels accurately.
