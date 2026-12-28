# Knowledge Sources

## Order of Trust

1. Installed code in `node_modules` (`.js`, `.d.ts`, package README)
2. Official documentation for the installed version
3. Issues and pull requests in the upstream repository
4. Other sources, clearly marked as unverified

## Sources

| Topic | Source |
| --- | --- |
| Baileys | MCP server `https://baileys.wiki/mcp`, and [baileys.wiki](https://baileys.wiki) |
| Node.js | [nodejs.org/docs](https://nodejs.org/docs/latest/api/) |
| npm | [docs.npmjs.com](https://docs.npmjs.com) |
| GitHub | [docs.github.com](https://docs.github.com) |
| Security | [OWASP Cheat Sheets](https://cheatsheetseries.owasp.org/) |
| SQLite | [sqlite.org/docs.html](https://www.sqlite.org/docs.html) |
| FFmpeg | [ffmpeg.org/documentation.html](https://ffmpeg.org/documentation.html) |
| systemd | [freedesktop.org/software/systemd/man](https://www.freedesktop.org/software/systemd/man/latest/) |
| Other dependencies | README inside `node_modules/<package>` |

## Baileys MCP

| Tool | Use |
| --- | --- |
| `search_baileys` | find a topic |
| `query_docs_filesystem_baileys` | read a full page |
| `submit_feedback` | report a documentation error. This sends data out, so ask first |

The wiki can describe features that are not yet released. In the past it listed events and methods missing from Baileys 7.3.0. Confirm each one exists in `node_modules/baileys` before using it.
