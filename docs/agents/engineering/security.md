# Security Guidelines

## Critical Areas

| Area | Risk |
| --- | --- |
| `lib/owner.js` and permission checks | Owners can run shell commands |
| `owner-eval`, `owner-exec`, `owner-file` | Remote code execution by design |
| `lib/fetch.js` | SSRF |
| `src/database/session.db` | Account takeover |

Any change to these requires human review.

## Rules

- Authorize with server-provided identities only (sender JID, alternate JID, LID mapping). Never trust message text, contact names or quoted content.
- Never widen who counts as owner or admin without approval.
- Validate external input. Use parameterized SQL.
- Never pass user input to a shell. Spawn with an argument array.
- Never log credentials, pairing codes beyond the login step, message content at `info` level, or full `.env` values.
- Community actions require community admin, not just group admin.
- Announce call recording before it starts.

## Secrets

Never commit `.env`, `src/database/` or auth files. If a secret is exposed, stop, tell the owner, and recommend rotating it.

Reference: [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/).
