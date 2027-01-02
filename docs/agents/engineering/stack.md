# Technology Stack and Dependencies

The relevant `package.json`, lockfile, installed packages, and component documentation are the source of truth. Update this file only when the current stack itself changes.

Liora does not impose one programming language or runtime across the ecosystem. The canonical bot is Rust (`apps/bot-rs`, root Cargo workspace); Bun remains only as the website workspace toolchain. Technology adoption is evaluated for suitability, compatibility, security, maintenance, developer experience, sustainability, integration value, and meaningful improvement — not novelty alone.

## Current workspace stack

| Area | Current choice |
| --- | --- |
| Bot runtime | Rust `>=1.95` (sole bot runtime, `apps/bot-rs`); Bun `>=1.5.0` only for the website workspace |
| CI job | Rust 1.95 on Ubuntu in `rust.yml` for the bot; Bun on Ubuntu in `website.yml`; not a universal compatibility claim |
| Package manager | Cargo (bot); bun 1.5.0 with committed `bun.lock` (website only) |
| Script runtime | Root `package.json` bot scripts invoke Cargo; `bunfig.toml` applies to the website workspace only |
| Monorepo | Root Cargo workspace (bot) + Bun workspaces (`apps/website`) |
| Module system | Current packages use ESM; this is not an ecosystem-wide mandate |

## Bot application stack (`apps/bot-rs`)

| Area | Current choice |
| --- | --- |
| Language | Rust (edition 2021, `rust-version 1.95`) |
| WhatsApp | crate `whatsapp-rust` `0.9.0`; verify APIs against the installed crate source |
| Storage | SQLite via `rusqlite`; separate `whatsapp.db` (protocol) and `liora.db` (application) |
| Media | FFmpeg for conversion; media buffers are bounded and released after processing |
| Service | Installer-generated systemd unit (`liora`) with journald logging |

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

- For the bot, respect `Cargo.toml` and the committed root `Cargo.lock`; do not invent exact pins or switch to a Git dependency without authorization.
- For the website workspace, prefer a Bun built-in over a new package when it provides equivalent functionality, and install with `bun install --frozen-lockfile`.
- Adding, removing, or upgrading a dependency requires human approval. Do not hide conflicts with `--force`.
- Before proposing a package, check its maintainer, license, install scripts, native binaries, and release history.
- Evaluate both internal implementations and external dependencies for architectural value, API compatibility, runtime and language compatibility, dependency conflicts, performance, security, maintenance implications, developer experience, and long-term sustainability.
- Prefer interoperability over uniformity and appropriate technology over adoption for its own sake.
- Avoid redundant dependencies, overlapping abstractions, unnecessary wrappers, and implementations that create architectural fragmentation.
- After a whatsapp-rust upgrade, re-check event variants, builder options, and method signatures against the installed crate source.
- FFmpeg and native dependencies may require platform build tools; document unverified host requirements rather than assuming them.
- When a technology cannot be integrated safely or reliably, document the limitation instead of forcing its adoption.
