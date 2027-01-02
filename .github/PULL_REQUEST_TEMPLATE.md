## Description

<!-- Explain the problem, the affected component and boundaries, the change, and why this approach was chosen. -->

## Type of change

- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation
- [ ] Code style or formatting
- [ ] Refactoring
- [ ] Performance
- [ ] Tests
- [ ] Build or CI
- [ ] Dependencies

## Changes made

<!-- List the focused changes and identify the affected component or integration boundary. -->

-

## Related issues

<!-- Use Closes #<number> only when this change resolves the issue. -->

- Closes #
- Related to #

## Validation performed

<!-- Identify the component and list exact commands and their actual results. Do not mark a check as passed if it was not run. -->

- Component and scope:
- `cargo test` (bot, from repo root) — result:
- `cargo clippy --all-targets -- -D warnings` — result:
- `cargo fmt --check` — result:
- `bun run check` / `bun run lint` / `bun run test` (legacy app or website only, if touched) — result:
- Other commands — result:

### Test environment

- Simulated/stubbed tests: yes / no / not applicable
- Live WhatsApp or third-party testing: not performed / performed with approval — details:
- Repository-wide or unrelated component checks: not performed / performed — details:

## Documentation

- [ ] Internal links and relative paths were checked.
- [ ] Commands match the relevant `package.json` and repository configuration.
- [ ] Environment variables and examples were checked against the implementation.
- [ ] Historical changelog entries were preserved.
- [ ] Component documentation and integration impact were updated where applicable.
- [ ] Planned, experimental, and unverified claims are labeled or removed.
- [ ] No single language or runtime is presented as mandatory for unrelated components.

## Performance impact

- [ ] Not measured; no benchmark is claimed.
- [ ] Measured with this command and environment: <command and result>

## Breaking changes and migration

<!-- Describe compatibility impact, integration impact, migration steps, and rollback, or write None. -->

None / details:

## Security and operational impact

<!-- Describe credential, permission, database, external-service, deployment, or CI impact, or write None. -->

None / details:

## Unverified items and remaining risks

<!-- State anything that remains untested, uncertain, or requires maintainer decisions, including cross-component or CI limitations. -->

## Reviewer checklist

- [ ] The change is focused and preserves unrelated work.
- [ ] Component boundaries and dependency direction are respected.
- [ ] Validation claims match the evidence in this description.
- [ ] Documentation and historical records are consistent.
- [ ] Technology and maturity claims match current manifests and source code.
- [ ] Security, compatibility, and operational risks are addressed or explicitly accepted by a maintainer.

<!-- CI runs the repository's configured checks. Review their actual results; this template does not replace them. -->
