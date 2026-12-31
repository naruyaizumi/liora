# Security Guidelines

## Critical areas

| Area | Risk |
| --- | --- |
| `src/lib/owner.js` and permission checks | Owners can run commands with substantial host access. |
| `owner-eval`, `owner-exec`, and `owner-file` | Remote code execution, shell access, or file access by design. |
| `src/lib/fetch.js` | SSRF and unsafe outbound downloads. |
| `src/database/session.db` and `src/database/store.db` | Account takeover and private message exposure. |
| Plugin loader and external upload/downloader helpers | Untrusted code or third-party data crosses process and network boundaries. |

Any change to these areas requires human review.

## Rules

- Authorize with server-provided identities only (sender JID, alternate JID, and LID mapping). Never trust message text, contact names, or quoted content.
- Never widen who counts as owner or admin without approval.
- Validate external input and use parameterized store operations.
- Never pass untrusted input to a shell. Spawn with an argument array where possible.
- Never log credentials, pairing codes beyond the login step, message content at `info` level, or full `.env` values.
- Community actions require community admin, not just group admin.
- Announce call recording before it starts and obtain any required consent.
- Treat plugins as unsandboxed code and external providers as independent trust boundaries.

## Secrets

Never commit `.env`, `src/database/`, authentication files, or session data. If a secret is exposed, stop, tell the owner, and recommend rotating it and unlinking the affected session as appropriate.

Reference: [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/).
