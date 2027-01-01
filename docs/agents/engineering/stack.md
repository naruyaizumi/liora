# Technology Stack and Dependencies

`package.json` and `bun.lock` are the source of truth. Update this file only when the stack itself changes.

Liora is a Bun monorepo. Each application under `apps/` may use different technologies based on its actual requirements. Technology adoption is evaluated against architectural value, compatibility, security, maintenance implications, and long-term sustainability — not adopted for novelty alone.

## Workspace stack

| Area | Current choice |
| --- | --- |
| Runtime | Bun `>=1.5.0`, ESM only |
| CI job | Bun 1.5.0 on Ubuntu; this is configured validation, not a universal compatibility claim |
| Package manager | bun 1.5.0 with committed `bun.lock` |
| Script runtime | `bunfig.toml` sets `[run] bun = true`; package scripts execute under Bun |
| Monorepo | Bun workspaces with `apps/*` |

## Bot application stack (`apps/bot`)

| Area | Current choice |
| --- | --- |
| Language | TypeScript, ESM only |
| WhatsApp | npm dependency `baileys` `^7.4.0`; verify the installed version and APIs |
| Calls | Experimental `baileys-voip` and `node-datachannel`, loaded only when needed |
| Storage | `bun:sqlite`, with separate auth and message-store databases |
| Media | FFmpeg, `sharp`, `node-webpmux`, and `file-type` |
| Service | Installer-generated systemd, launchd, or native supervisor where supported |

## Website application stack (`apps/website`)

| Area | Current choice |
| --- | --- |
| Framework | Astro `^7.5.8` (static output) |
| Language | TypeScript |
| Styling | Custom CSS with design tokens |
| Content | Notion API (build-time ingestion only) |
| Search | Pagefind (static index) |
| Hosting | Cloudflare Pages |

## Dependency management

- Prefer a Bun built-in over a new package.
- Adding, removing, or upgrading a dependency requires human approval.
- Respect the ranges in `package.json` and the resolved versions in `bun.lock`; do not invent exact pins or switch to a Git dependency without authorization.
- Install with `bun install --frozen-lockfile`. Do not hide conflicts with `--force` or add another package manager's lockfile as a routine change.
- Before proposing a package, check its maintainer, license, install scripts, native binaries, and release history.
- Evaluate both internal implementations and external dependencies for architectural value, API compatibility, runtime and language compatibility, dependency conflicts, performance, security, maintenance implications, and long-term sustainability.
- Prefer native capabilities and existing infrastructure when they provide equivalent functionality without unnecessary complexity.
- Avoid redundant dependencies, overlapping abstractions, unnecessary wrappers, and implementations that create architectural fragmentation.
- After a Baileys upgrade, re-check event names, socket options, and method signatures against the installed `.d.ts` files.
- FFmpeg and native dependencies may require platform build tools; document unverified host requirements rather than assuming them.
- When a technology cannot be integrated safely or reliably, document the limitation instead of forcing its adoption.
