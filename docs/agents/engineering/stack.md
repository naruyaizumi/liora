# Technology Stack and Dependencies

`package.json` is the source of truth. Update this file only when the stack itself changes.

## Stack

| Area | Choice |
| --- | --- |
| Runtime | Node.js 22, 24 and 26 LTS, ESM only |
| Package manager | pnpm 12, committed `pnpm-lock.yaml` |
| WhatsApp | `baileys` (official package, pinned exactly) |
| Calls | `baileys-voip`, `node-datachannel` (loaded only when needed) |
| Storage | `node:sqlite` |
| Media | FFmpeg, `sharp`, `node-webpmux`, `file-type` |
| Service | systemd or the installer's supervisor |

## Dependency Management

- Prefer a Node.js built-in over a new package.
- Adding, removing or upgrading a dependency requires human approval.
- Pin exactly: `baileys`, `baileys-voip`, `node-datachannel`, `qrcode`.
- Before proposing a package, check its maintainer, license, install scripts, native binaries and release age. Avoid releases younger than two weeks unless the owner accepts the risk.
- Install with `pnpm install --frozen-lockfile`. Do not hide conflicts with `--force`.
- After a Baileys upgrade, re-check event names, socket options and method signatures against the new `.d.ts` files.
