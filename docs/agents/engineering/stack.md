# Technology Stack and Dependencies

`package.json` and `pnpm-lock.yaml` are the source of truth. Update this file only when the stack itself changes.

## Stack

| Area | Current choice |
| --- | --- |
| Runtime | Node.js `>=22.24.0 <27`, ESM only |
| CI matrix | Node.js 22, 24, and 26 on Ubuntu; this is configured validation, not a universal compatibility claim |
| Package manager | pnpm 12.31.0 with committed `pnpm-lock.yaml` |
| WhatsApp | npm dependency `baileys` `^7.3.1`; verify the installed version and APIs |
| Calls | Experimental `baileys-voip` and `node-datachannel`, loaded only when needed |
| Storage | `node:sqlite`, with separate auth and message-store databases |
| Media | FFmpeg, `sharp`, `node-webpmux`, and `file-type` |
| Service | Installer-generated systemd, launchd, or native supervisor where supported |

## Dependency management

- Prefer a Node.js built-in over a new package.
- Adding, removing, or upgrading a dependency requires human approval.
- Respect the ranges in `package.json` and the resolved versions in `pnpm-lock.yaml`; do not invent exact pins or switch to a Git dependency without authorization.
- Install with `pnpm install --frozen-lockfile`. Do not hide conflicts with `--force` or add another package manager's lockfile as a routine change.
- Before proposing a package, check its maintainer, license, install scripts, native binaries, and release history.
- After a Baileys upgrade, re-check event names, socket options, and method signatures against the installed `.d.ts` files.
- FFmpeg and native dependencies may require platform build tools; document unverified host requirements rather than assuming them.
