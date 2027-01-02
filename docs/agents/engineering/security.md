# Security Guidelines

These guidelines apply across the Liora monorepo. Component-specific security areas are listed below.

## Critical areas

| Area | Risk |
| --- | --- |
| `apps/bot-rs/src/owner.rs` permission checks | Owners can run commands with substantial host access. |
| `owner-eval`, `owner-exec`, and `owner-file` (bot) | Remote code execution, shell access, or file access by design. |
| `apps/bot-rs/src/ssrf.rs` and outbound downloads | SSRF and unsafe outbound downloads. |
| `whatsapp.db` and `liora.db` | Account takeover and private message exposure. |
| Bot plugin loader and external upload/downloader helpers | Untrusted code or third-party data crosses process and network boundaries. |
| Notion integration (`apps/website`) | Build-time credentials and content ingestion. |

Any change to these areas requires human review.

## Rules

- Authorize bot owners and admins with server-provided identities only (sender JID, alternate JID, and LID mapping). Never trust message text, contact names, or quoted content.
- Never widen who counts as owner or admin without approval.
- Validate external input and use parameterized store operations.
- Never pass untrusted input to a shell. Spawn with an argument array where possible.
- Never log credentials, pairing codes beyond the login step, message content at `info` level, or full `.env` values.
- Community actions require community admin, not just group admin.
- Announce bot call recording before it starts and obtain any required consent.
- Treat bot plugins as unsandboxed code and external providers as independent trust boundaries.
- Keep Notion credentials build-time only and sanitize rendered content.
- The WhatsApp bot is an unofficial integration. Do not imply guaranteed 100% stability, permanent compatibility, official affiliation with WhatsApp or Meta, or live-account verification without evidence.

## Secrets

Never commit `.env`, the bot data directory (`whatsapp.db`, `liora.db`), authentication files, session data, or website credentials. If a secret is exposed, stop, tell the owner, and recommend rotating it and unlinking the affected session as appropriate.

Reference: [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/).
