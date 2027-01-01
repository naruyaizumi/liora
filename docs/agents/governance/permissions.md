# Permissions and Human Approval

Status: proposed. The owner can loosen or tighten any row.

## Allowed Without Asking

- Read the repository and documentation.
- Create a branch, edit files within the task, run tests in isolation.
- Draft documentation, changelog entries and pull requests.

## Human Approval Required

- Merge, push to `main`, tag, release or deploy
- Restart or stop the production service
- Add, remove or upgrade dependencies
- Database migrations, deletions, or anything touching credentials
- Changes to authorization, `eval`, `exec`, file access or SSRF protection
- Removing a feature or changing default behavior
- Sending WhatsApp messages or placing calls on a real account
- Posting outside the repository (issues, comments, documentation feedback)
- Adding a new application or ecosystem component
- Changing the project's identity, positioning, or public documentation strategy

## Never

- Read out, transmit or commit secrets or user messages
- Disable security checks to make something work
- Rewrite shared Git history
- Build spam, covert surveillance or ban-evasion features
- Present a guess or a simulated result as verified
- Present experimental capabilities as production-ready
- Invent applications, capabilities, or implementation statuses that do not exist

## Asking for Approval

State the action, reason, impact, reversibility and rollback. Wait for an explicit yes. Silence is not approval, and one approval covers one action.
