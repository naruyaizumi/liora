<a id="top"></a>

# Security Policy

This security policy applies to the Liora open-source technology ecosystem monorepo, including the current applications under `apps/`. Component-specific risks are identified below.

## Scope and supported versions

Check the root [`package.json`](../package.json) and the relevant `apps/*/package.json` for current package versions. This repository does not publish a supported-version matrix or a backport guarantee. Do not assume that an older release receives security fixes; review the available release notes and fixes for the version you operate.

The current release workflow can mark version suffixes such as `-rc.2` as prereleases. A release or CI result is not, by itself, a production-readiness or security guarantee.

## Reporting a vulnerability

Do not report security vulnerabilities through public GitHub issues or pull requests.

Email [sexystyle088@gmail.com](mailto:sexystyle088@gmail.com?subject=Security%20Vulnerability%20Report) with:

- The affected component, Liora version, and commit, if known.
- Runtime, package manager, and operating system for that component.
- Affected component and a clear description of the issue.
- Reproduction steps and the expected versus actual behavior.
- Potential impact and any preconditions.
- A proof of concept only when it can be shared safely.

Remove passwords, pairing codes, session data, private messages, tokens, Notion credentials, and other secrets from the report. Use a controlled test account and do not test systems you do not own or have permission to test.

The repository does not guarantee a fixed acknowledgment, patch, or disclosure timeline. Coordinate any disclosure privately with the maintainer and follow their instructions.

## Security-sensitive areas

| Area | Why it matters |
| --- | --- |
| `apps/bot-rs/src/` owner permission checks | Owners can invoke commands with substantial host access. |
| Bot `eval`/`exec` owner commands | These features can execute code or run shell commands and must remain strictly owner-gated. |
| `apps/bot-rs/src/ssrf.rs` and outbound URL handling | SSRF protections must be preserved by all callers. |
| `whatsapp.db` (protocol state) and `liora.db` (application data) | Authentication and message data are sensitive and must not be committed or exposed. |
| Bot plugin loader and plugins | Plugins run with the bot process's privileges and are not sandboxed. |
| Bot downloader and uploader helpers | Third-party services can receive content and have independent availability and retention terms. |
| Experimental bot call features | Call handling and recording require careful account and consent review. |
| Website Notion integration | Build-time credentials and content ingestion must remain private and sanitized. |

Changes to authorization, owner identity matching, evaluation/shell/file access, call handling, credential storage, database migrations, or website content-ingestion security require explicit human review.

## Operational security checklist

Before deployment, follow the checklist for the component you are operating:

### Bot

- [ ] Use Rust `>=1.95` and the committed root `Cargo.lock` for the bot workspace.
- [ ] Review `.env` and replace example credentials or pairing codes.
- [ ] Limit `OWNERS` to trusted people.
- [ ] Review every installed plugin and disable features you do not need.
- [ ] Run the bot as a dedicated non-root user where the platform permits it.
- [ ] Protect `.env`, the bot data directory (`whatsapp.db`, `liora.db`), backups, and logs with appropriate permissions.
- [ ] Ensure only one bot instance uses a given authentication or store database.

### Website

- [ ] Keep Notion credentials build-time only and out of browser bundles.
- [ ] Review rendered Notion content and media handling.
- [ ] Protect deployment secrets and use least-privilege CI permissions.

For every component:

- [ ] Review the repository's CI security jobs and any available security advisories.
- [ ] Verify pairing and owner-only access on a controlled account when the bot is in scope.
- [ ] Review logs without exposing private message content or credentials.
- [ ] Test backups and restore procedures without weakening their permissions.
- [ ] Recheck third-party upload/download behavior and external data exposure when applicable.

## Known limitations

- The WhatsApp bot (`apps/bot-rs`) is an unofficial integration. It uses the third-party whatsapp-rust library, not the official WhatsApp Business Platform API, and is not affiliated with WhatsApp or Meta. Account restriction remains possible.
- The bot's stability is not guaranteed to be 100%. Compatibility and availability may change because of external platforms, protocol changes, upstream libraries, dependencies, and third-party services. Liora does not guarantee permanent compatibility or suitability for every production environment.
- Some bot functionality may be experimental or unverified. Live behavior must not be claimed as tested without actual verification. External limitations must be distinguished from defects in Liora's own implementation.
- Bot plugins are not isolated from the host. Owner commands can have full process privileges.
- SQLite databases are local files; the repository does not claim encryption at rest or a particular backup retention policy.
- External upload and downloader providers have their own privacy, availability, and retention policies.
- `safeFetch` reduces specific SSRF risks but does not make every third-party response or destination trustworthy.
- Automated tests use simulated interactions; they do not prove live-account compatibility.
- The website's static build and Notion ingestion do not, by themselves, verify a live deployment or content availability.

See [the root disclaimer](../README.md#disclaimer) for the authoritative WhatsApp integration disclaimer.

## Resources

- [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/)
- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [GitHub Security Advisories](https://docs.github.com/en/code-security/security-advisories)
- [whatsapp-rust repository](https://github.com/oxidezap/whatsapp-rust)

## Contact

Security reports: [sexystyle088@gmail.com](mailto:sexystyle088@gmail.com).

Do not open a public issue for a vulnerability. Include only information that is safe to share and follow the maintainer's coordinated-disclosure instructions.

<p align="center">
  <a href="#top">Back to top</a>
</p>
