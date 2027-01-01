# Git and Pull Requests

Status: agent operational guidance. The human owner can adjust the workflow for a task.

## Branching

- `main` stays deployable. Agents never push to it directly.
- In the provided AI development environment, use `vibe/<short-slug>-<suffix>` unless the human supplies another branch name.
- Human contributors may use their own descriptive branch workflow; do not rewrite shared history.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): summary`, with a concise imperative subject. Use a component scope when it helps identify the affected domain.

## Before committing

- Check `git status` and the full diff.
- Confirm no database, session, `.env`, log, coverage, or temporary file is staged.
- Stage task files explicitly; do not use `git add .` when generated artifacts are present.
- Do not revert or reformat changes you did not make.
- Confirm the change is limited to the assigned component or documented integration boundary.

## Pull request

Include:

1. Problem and evidence.
2. What changed and why this approach was chosen.
3. Affected component and integration impact.
4. Exact commands and results, marked simulated or live.
5. Risks, migration steps, and rollback where relevant.
6. What was not verified.

Open a draft pull request unless the task explicitly asks for ready-for-review delivery. A human reviews and merges. Keep the change small enough to review in one sitting.
