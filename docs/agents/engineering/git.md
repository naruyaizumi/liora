# Git and Pull Requests

Status: proposed. Confirm against the owner's current practice.

## Branching

- `main` stays deployable. Agents never push to it directly.
- Branch names: `fix/…`, `feat/…`, `refactor/…`, `docs/…`, `chore/…`.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/): `type(scope): summary`, imperative, under 72 characters.

## Before Committing

- Check `git status` and the full diff.
- Confirm no database, session, `.env` or temporary file is staged.
- Do not revert or reformat changes you did not make.

## Pull Request

Include:

1. Problem and evidence
2. What changed and why this approach
3. Tests run, marked simulated or live
4. Risks, migration steps and rollback
5. What was not verified

Keep it small enough to review in one sitting. A human merges.
