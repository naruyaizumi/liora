<a id="top"></a>

# Security Policy

This security policy applies to the Liora open-source technology ecosystem monorepo, including all applications under `apps/`.

## Scope and supported versions

Check [`package.json`](../package.json) and the relevant `apps/*/package.json` for current package versions. This repository does not publish a supported-version matrix or a backport guarantee. Do not assume that an older release receives security fixes; review the available release notes and fixes for the version you operate.

The current release workflow can mark version suffixes such as `-rc.2` as prereleases. A release or CI result is not, by itself, a production-readiness or security guarantee.

## Reporting a vulnerability

Do not report security vulnerabilities through public GitHub issues or pull requests.

Email [sexystyle088@gmail.com](mailto:sexystyle088@gmail.com?subject=Security%20Vulnerability%20Report) with:

- The affected Liora version and commit, if known.
- Bun version and operating system.
- Affected component and a clear description of the issue.
- Reproduction steps and the expected versus actual behavior.
- Potential impact and any preconditions.
- A proof of concept only when it can be shared safely.

Remove passwords, pairing codes, session data, private messages, tokens, and other secrets from the report. Use a controlled test account and do not test systems you do not own or have permission to test.

The repository does not guarantee a fixed acknowledgment, patch, or disclosure timeline. Coordinate any disclosure privately with the maintainer and follow their instructions.

## Security-sensitive areas

| Area | Why it matters |
| --- | --- |
| `src/lib/owner.js` and permission checks | Owners can invoke commands with substantial host access. |
| `owner-eval`, `owner-exec`, and `owner-file` | These features can execute code, run shell commands, or access files. |
| `src/lib/fetch.js` | Outbound URL handling includes SSRF protections; callers must preserve them. |
| `src/database/session.db` and `src/database/store.db` | Authentication and message data are sensitive and must not be committed or exposed. |
| Plugin loader and plugins | Plugins run with the bot process's privileges and are not sandboxed. |
| Downloader and uploader helpers | Third-party services can receive content and have independent availability and retention terms. |
| Experimental call features | Call handling and recording require careful account and consent review. |

Changes to authorization, owner identity matching, evaluation/shell/file access, call handling, credential storage, or database migrations require explicit human review.

## Operational security checklist

Before deployment:

- [ ] Use a compatible Bun version and the committed lockfile.
- [ ] Review `.env` and replace example credentials or pairing codes.
- [ ] Limit `OWNERS` to trusted people.
- [ ] Review every installed plugin and disable features you do not need.
- [ ] Run Liora as a dedicated non-root user where the platform permits it.
- [ ] Protect `.env`, `src/database/`, backups, and logs with appropriate permissions.
- [ ] Ensure only one Liora instance uses a given authentication or store database.
- [ ] Review the repository's CI security jobs and any available security advisories.

After deployment:

- [ ] Verify pairing and owner-only access on a controlled account.
- [ ] Review logs without exposing private message content or credentials.
- [ ] Test backups and restore procedures without weakening their permissions.
- [ ] Recheck third-party upload/download behavior and external data exposure.

## Known limitations

- The WhatsApp bot (`apps/bot`) uses an unofficial WhatsApp client library (Baileys), not the official WhatsApp Business Platform API. It is not affiliated with WhatsApp or Meta. Account restriction remains possible. Its behavior, compatibility, availability, and stability may vary depending on external platforms and changes outside Liora's control. Liora does not guarantee 100% stability, permanent compatibility, or suitability for every production environment.
- Plugins are not isolated from the host. Owner commands can have full process privileges.
- `bun:sqlite` databases are local files; the repository does not claim encryption at rest or a particular backup retention policy.
- External upload and downloader providers have their own privacy, availability, and retention policies.
- `safeFetch` reduces specific SSRF risks but does not make every third-party response or destination trustworthy.
- Automated tests use simulated WhatsApp interactions; they do not prove live-account compatibility.

## Resources

- [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/)
- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [GitHub Security Advisories](https://docs.github.com/en/code-security/security-advisories)
- [Baileys repository](https://github.com/WhiskeySockets/Baileys)

## Contact

Security reports: [sexystyle088@gmail.com](mailto:sexystyle088@gmail.com).

Do not open a public issue for a vulnerability. Include only information that is safe to share and follow the maintainer's coordinated-disclosure instructions.

<p align="center">
  <a href="#top">Back to top</a>
</p>

