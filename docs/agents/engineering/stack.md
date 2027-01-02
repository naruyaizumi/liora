# Technology Stack and Dependencies

The relevant `package.json`, lockfile, installed packages, and component documentation are the source of truth. Update this file only when the current stack itself changes.

Liora does not impose one programming language or runtime across the ecosystem. The canonical bot is Rust (`apps/bot-rs`, root Cargo workspace); Bun workspaces remain only for the legacy `apps/bot` production app and the website. Technology adoption is evaluated for suitability, compatibility, security, maintenance, developer experience, sustainability, integration value, and meaningful improvement — not novelty alone.

## Current workspace stack

| Area | Current choice |
| --- | --- |
| Bot runtime | Rust `>=1.95` (canonical, `apps/bot-rs`); Bun `>=1.5.0` only for the legacy `apps/bot` and the website |
| CI job | Rust toolchain on Ubuntu in `rust.yml` (official); Bun 1.5.0 in `ci.yml` only while `apps/bot` is production |
| Package manager | Cargo for the bot; bun 1.5.0 with committed `bun.lock` for the legacy app/website |
| Script runtime | `bunfig.toml` sets `[run] bun = true`; current package scripts execute under Bun |
| Monorepo | Cargo workspace (bot) + Bun workspaces (`apps/*` legacy/website) |
| Module system | Current packages use ESM; this is not an ecosystem-wide mandate |

## Bot application stack (`apps/bot-rs`, canonical; legacy `apps/bot` noted where relevant)

| Area | Current choice |
| --- | --- |
| Language | TypeScript, ESM |
| WhatsApp | npm dependency `baileys` `^7.4.0`; verify the installed version and APIs |
| Calls | Experimental `baileys-voip` and `node-datachannel`, loaded only when needed |
| Storage | `bun:sqlite`, with separate auth and message-store databases |
| Media | FFmpeg, `sharp`, `node-webpmux`, and `file-type` |
| Service | Installer-generated systemd, launchd, or native supervisor where supported |

## Website application stack (`apps/website`)

| Area | Current choice |
| --- | --- |
| Framework | Astro `^7.5.8` with static output |
| Language | TypeScript |
| Styling | Custom CSS with design tokens |
| Content | Notion API, build-time ingestion only |
| Search | Pagefind static index |
| Deployment | Static output; Cloudflare Pages configuration is a maintainer reference |

## Exploration areas, not current support claims

Rust, Go, Python, Node.js, other runtimes, other frontend frameworks, different database systems, different build and package systems, edge computing, and distributed systems may be evaluated for future components. Their mention here does not mean they are implemented, supported, or compatible with the current workspace without assessment.

## Dependency management

- For the current Bun workspaces, prefer a Bun built-in over a new package when it provides equivalent functionality.
- Adding, removing, or upgrading a dependency requires human approval.
- Respect the ranges in the relevant `package.json` and resolved versions in `bun.lock`; do not invent exact pins or switch to a Git dependency without authorization.
- Install the current workspaces with `bun install --frozen-lockfile`. Do not hide conflicts with `--force` or add another package manager's lockfile as a routine change.
- A future component with different tooling must document its approved setup and lockfile rather than silently imposing the current Bun workspace.
- Before proposing a package, check its maintainer, license, install scripts, native binaries, and release history.
- Evaluate both internal implementations and external dependencies for architectural value, API compatibility, runtime and language compatibility, dependency conflicts, performance, security, maintenance implications, developer experience, and long-term sustainability.
- Prefer interoperability over uniformity and appropriate technology over adoption for its own sake.
- Avoid redundant dependencies, overlapping abstractions, unnecessary wrappers, and implementations that create architectural fragmentation.
- After a Baileys upgrade, re-check event names, socket options, and method signatures against the installed `.d.ts` files.
- FFmpeg and native dependencies may require platform build tools; document unverified host requirements rather than assuming them.
- When a technology cannot be integrated safely or reliably, document the limitation instead of forcing its adoption.
