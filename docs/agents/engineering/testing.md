# Testing and Validation

Tests and validation are component-specific. Each application under `apps/` organizes and runs its own tests. Do not require unrelated applications to be built or tested unless a genuine dependency requires it.

## Bot baseline

```bash
cargo test
cargo clippy --all-targets -- -D warnings
cargo fmt --check
```

The bot uses Rust's built-in test runner with unit and integration tests colocated in `src/`. Add a regression test for a fixed bug when the behavior can be tested safely.

## Website baseline

```bash
bun run --filter @liora/website check
bun run --filter @liora/website test
bun run --filter @liora/website build
```

Website tests use mock Notion responses for routine testing.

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
| Cross-component interface | Integration-impact assessment and validation of every genuinely affected component. |

## Rules

- Use a throwaway directory and database for bot tests. Never test against live `whatsapp.db`/`liora.db` files.
- Simulate WhatsApp with mocked transport events; keep the real whatsapp-rust types where tests require them.
- Label every result as simulated or live.
- Live tests on a real number need human approval. Use a spare number.
- Do not claim a check passed unless you executed it and observed its result.
- Run the tests relevant to the component you changed; report repository-wide checks separately.
- The current root CI workflow is primarily bot-focused and repository-wide; the website has a separate workflow. Do not claim comprehensive component-level CI for every future component.
- Do not present experimental or planned capabilities as production-ready. Distinguish maturity levels accurately.
