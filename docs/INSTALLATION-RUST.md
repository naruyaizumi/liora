# Installing Liora (Rust runtime)

This guide covers installing and managing the Liora bot (`apps/bot`, Rust +
whatsapp-rust 0.9) — the sole and official runtime. Default production installs
download a verified prebuilt binary; no Rust toolchain is needed.
See [RELEASING.md](RELEASING.md) for how release binaries are built and published.

No Bun, Node.js, or pnpm is required for the bot.

## Supported platforms

| Component | Requirement |
| --- | --- |
| OS | Ubuntu / Debian / macOS (detected via `uname` + `/etc/os-release`); Windows is not supported |
| Architecture | x86_64 or aarch64 |
| Runtime | Rust 1.95+ (installed automatically in source mode; not needed for verified release binaries) |
| Service manager | systemd on Linux, launchd on macOS (auto-detected); native PID-file mode without a service manager |
| WhatsApp account | Required for live use; use an account you control. **Never pair a production account during testing.** |

## System requirements

- root or passwordless sudo (system installs to `/opt/liora`); a non-root user can install to `~/liora` without sudo
- `curl` (installed if missing), `git` (source mode), `ca-certificates`
- ~2 GB free disk for a source build; ~200 MB for a release binary
- outbound HTTPS to GitHub (source mode) or the release artifact host (prod mode)

## One-command installation

Once an official installer URL is published (it is **not** published yet — do not use
an invented URL), the flow will be:

```bash
curl -fsSL <official-install-url> | bash
```

Until then, install from a checkout:

```bash
bash install.sh            # interactive; prod mode installs the verified prebuilt binary
# (no Rust toolchain needed). Source build: bash install.sh --mode source
LIORA_YES=1 LIORA_START=1 bash install.sh   # unattended
```

### What the installer does

1. Detects OS and architecture; aborts on unsupported platforms.
2. Checks root/sudo; installs missing system packages (`curl`, `git`, `ca-certificates`).
3. Installs the binary:
   - **prod mode (default):** downloads a release binary **only** when
     `LIORA_RELEASE_URL` + `LIORA_RELEASE_SHA256` are provided and the SHA-256
     verifies; otherwise falls back to a source build with a warning.
   - **source mode (`--mode source`):** installs the Rust toolchain via rustup
     (>= 1.95), clones the repo, `cargo build --release --locked`.
4. Creates `/opt/liora` (root) or `~/liora` (user) with `bin/`, `data/`, `backups/`, `src/`.
5. Creates `.env` from `.env.example` **only if absent** (mode 0600) — never overwritten.
6. Creates the dedicated `liora` service user and sets ownership (system installs).
7. Renders and installs the systemd unit from `apps/bot/deploy/liora.service.in`, `daemon-reload`, `enable` (start only with `--start` or confirmation).
8. Verifies offline: runs the binary with `LIORA_DRY_RUN=1` so config, SQLite stores,
   and transport are constructed **without any WhatsApp connection**.

The installer is idempotent — re-running it is safe and resumes cleanly.

## Configuration

Edit `/opt/liora/.env` (or `~/liora/.env`). Key variables (full list in
`apps/bot/.env.example`):

| Variable | Meaning |
| --- | --- |
| `OWNERS` | Comma-separated owner phone numbers (owner-gated commands) |
| `PAIRING_NUMBER` / `PAIRING_CODE` | First-run device linking only |
| `SELF` | `true` = owners-only mode |
| `LIORA_DATABASE_DIR` | Where `whatsapp.db` (protocol/session, managed by whatsapp-rust) and `liora.db` (app data) live — default `<install>/data` |
| `LIORA_LOG_LEVEL` | silent/error/warn/info/debug/trace |
| `STORE_*`, `HOT_STORE_*` | Cold/hot store bounds |
| `GITHUB_WEBHOOK_SECRET` | Enables the GitHub webhook listener on :3000 |

Keep `.env` private (0600). Never commit it.

## Managing the service

```bash
apps/bot/scripts/liora-ctl.sh start|stop|restart|status
apps/bot/scripts/liora-ctl.sh logs        # follow (journalctl or native log)
apps/bot/scripts/liora-ctl.sh tail 100
apps/bot/scripts/liora-ctl.sh doctor      # binary/config/data/service + dry-run check
apps/bot/scripts/liora-ctl.sh backup      # tar .env + data/ into backups/ (0600)
apps/bot/scripts/liora-ctl.sh restore <file>
apps/bot/scripts/liora-ctl.sh update [ref]   # backup → rebuild → verify → swap → rollback on failure
apps/bot/scripts/liora-ctl.sh uninstall [--purge-data]
```

With systemd installed, the same operations go through `systemctl` on the
`liora` unit. Without systemd, a PID-file mode is used.

`uninstall` removes the binary/service but **never deletes databases, session
credentials, or `.env`** unless `--purge-data` is explicitly confirmed.

## systemd unit

Rendered from `apps/bot/deploy/liora.service.in`:

- dedicated `liora` user (never root), `WorkingDirectory=/opt/liora`, `EnvironmentFile=/opt/liora/.env`
- `Type=exec`, `Restart=always`, `RestartSec=5`, start-limit burst 5/60s
- `KillSignal=SIGTERM`, `TimeoutStopSec=30` (graceful shutdown drains in-flight handlers)
- journald logging (`SyslogIdentifier=liora`)
- `TasksMax=4096`, `LimitNOFILE=262144`; memory/CPU limits are set from measured defaults only

## Upgrade and rollback

`liora-ctl.sh update [ref]` (source installs): stop → backup (`.env` + `data/`) →
fetch/checkout ref → `cargo build --release --locked` → keep old binary →
offline dry-run of the new binary → swap → start. If the dry-run fails, the old
binary is restored automatically. Databases are never modified by update; schema
migrations run inside the app on start and are non-destructive.

## Backup and restore

`backup` writes `backups/liora-backup-<UTC>.tar.gz` containing `.env` and `data/`
(`whatsapp.db` = protocol/session, `liora.db` = app data), mode 0600.
`restore <file>` overwrites them after confirmation. Stop the service before
restoring.

## Clean-environment testing

`apps/bot/scripts/test-install.sh` simulates a first-time user in a fresh temp
directory (no Liora dirs, no `.env`, no databases, native backend, stub binary via
`LIORA_FAKE_BIN=1`) and asserts: artifacts, permissions (0600/0700), idempotent
re-run, doctor/status/backup contents, native start/stop, uninstall data
preservation. **Result: all 5 phases pass.**

**Not yet covered:** the systemd path (unit install, enable/start, journalctl)
requires a real Ubuntu/Debian VM or systemd-enabled container; it is not claimed
tested here.

## Troubleshooting

- `unsupported OS` — only Ubuntu/Debian are supported initially.
- `dry-run verification failed` — check `.env` values and `LIORA_DATABASE_DIR` permissions.
- Service exits 78 — terminal WhatsApp disconnect (logged out / replaced); re-pair deliberately.
- `liora-ctl.sh status` inactive after start — check `journalctl -u liora` or `~/liora/liora.log`.

## Uninstallation

```bash
apps/bot/scripts/liora-ctl.sh uninstall
```

Removes the binary, service unit, and scripts; keeps `.env`, databases, and
backups. Use `--purge-data` (with confirmation) to also delete data.
