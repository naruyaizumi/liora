# Knowledge Sources

## Order of trust

1. Current repository implementation, configuration, tests, and lockfile.
2. Installed code in `node_modules` (`.js`, `.d.ts`, and package README).
3. Official documentation for the installed version.
4. Upstream issues and pull requests, clearly marked as external context.
5. Other sources, clearly marked as unverified.

## Sources

| Topic | Source |
| --- | --- |
| Baileys (bot) | Installed `node_modules/baileys` and the official repository/documentation for the installed version |
| bun | [bun.sh/docs](https://bun.sh/docs) |
| Astro (website) | [astro.build](https://astro.build) |
| Notion API (website) | [developers.notion.com](https://developers.notion.com) |
| GitHub | [docs.github.com](https://docs.github.com) |
| Security | [OWASP Cheat Sheets](https://cheatsheetseries.owasp.org/) |
| SQLite | [sqlite.org/docs.html](https://www.sqlite.org/docs.html) |
| FFmpeg | [ffmpeg.org/documentation.html](https://ffmpeg.org/documentation.html) |
| systemd | [freedesktop.org/software/systemd/man](https://www.freedesktop.org/software/systemd/man/latest/) |
| Other dependencies | README and type declarations inside `node_modules/<package>` |

External wikis can describe unreleased or different APIs. Confirm every event, method, option, and configuration claim against the installed version before using it.

If a documentation connector is explicitly connected to an agent session, use it after checking the installed package. Do not assume that MCP tools or a particular wiki service are available in every session.
