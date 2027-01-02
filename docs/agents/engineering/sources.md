# Knowledge Sources

## Order of trust

1. Current repository implementation, configuration, tests, component manifests, and lockfile.
2. Installed code in `node_modules` (`.js`, `.d.ts`, and package README).
3. Official documentation for the installed version.
4. Upstream issues and pull requests, clearly marked as external context.
5. Other sources, clearly marked as unverified.

## Sources

| Topic | Source |
| --- | --- |
| whatsapp-rust (bot) | Installed crate source (`~/.cargo/registry/.../whatsapp-rust-0.9.0`) and the official repository/documentation for the installed version |
| Bun (website workspace only) | [bun.sh/docs](https://bun.sh/docs) |
| Astro and Pagefind (website) | [astro.build](https://astro.build) and the installed Pagefind documentation |
| Notion API (website) | [developers.notion.com](https://developers.notion.com) and the installed integration client |
| GitHub | [docs.github.com](https://docs.github.com) |
| Security | [OWASP Cheat Sheets](https://cheatsheetseries.owasp.org/) |
| SQLite | [sqlite.org/docs.html](https://www.sqlite.org/docs.html) |
| FFmpeg | [ffmpeg.org/documentation.html](https://ffmpeg.org/documentation.html) |
| systemd | [freedesktop.org/software/systemd/man](https://www.freedesktop.org/software/systemd/man/latest/) |
| Other dependencies | README and type declarations inside `node_modules/<package>` |

External wikis can describe unreleased or different APIs. Confirm every event, method, option, command, and configuration claim against the installed version and current repository before using it.

If a documentation connector is explicitly connected to an agent session, use it after checking the installed package. Do not assume that MCP tools or a particular wiki service are available in every session.

Planned technologies and exploration areas are not evidence of implemented support. Label them as direction rather than current capability.
