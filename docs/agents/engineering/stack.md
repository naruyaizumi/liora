# Technology Stack and Dependencies

`package.json` and `bun.lock` are the source of truth. Update this file only when the stack itself changes.

## Stack

| Area | Current choice |
| --- | --- |
| Runtime | Bun `>=1.5.0`, ESM only |
| CI job | Bun 1.5.0 on Ubuntu; this is configured validation, not a universal compatibility claim |
| Package manager | bun 1.5.0 with committed `bun.lock` |
| Script runtime | `bunfig.toml` sets `[run] bun = true`; package scripts execute under Bun |
| WhatsApp | npm dependency `baileys` `^7.3.1`; verify the installed version and APIs |
| Calls | Experimental `baileys-voip` and `node-datachannel`, loaded only when needed |
| Storage | `bun:sqlite`, with separate auth and message-store databases |
| Media | FFmpeg, `sharp`, `node-webpmux`, and `file-type` |
| Service | Installer-generated systemd, launchd, or native supervisor where supported |

## Dependency management

- Prefer a Bun built-in over a new package.
- Adding, removing, or upgrading a dependency requires human approval.
- Respect the ranges in `package.json` and the resolved versions in `bun.lock`; do not invent exact pins or switch to a Git dependency without authorization.
- Install with `bun install --frozen-lockfile`. Do not hide conflicts with `--force` or add another package manager's lockfile as a routine change.
- Before proposing a package, check its maintainer, license, install scripts, native binaries, and release history.
- After a Baileys upgrade, re-check event names, socket options, and method signatures against the installed `.d.ts` files.
- FFmpeg and native dependencies may require platform build tools; document unverified host requirements rather than assuming them.
