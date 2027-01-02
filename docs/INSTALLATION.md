<a id="top"></a>

# Installation and operation

## Official path: Rust runtime (`apps/bot-rs`)

Liora's canonical runtime is Rust. Install the WhatsApp bot from the repository with the
Rust installer (no Bun, Node.js, or pnpm required):

```bash
bash apps/bot-rs/install.sh
```

See [docs/INSTALLATION-RUST.md](INSTALLATION-RUST.md) for the full clean-VPS workflow
(systemd service `liora`, management CLI, backup/update/rollback) and
[apps/bot-rs/README.md](../apps/bot-rs/README.md) for development commands. The
installation system is being finalized in review; until a published release binary
exists, the installer builds from source with the Rust toolchain.

## Legacy path: Bun runtime (`apps/bot`) — production only

The sections below describe the legacy Bun/Baileys implementation (`apps/bot`), which is
retained **only** as the current production deployment until cutover to the Rust runtime
is explicitly approved. Do not use it for new development. Start with [the legacy bot
README](../apps/bot/README.md). Ecosystem-wide identity and principles are in
[PROJECT.md](../PROJECT.md).

## Legacy requirements

| Component | Requirement |
| --- | --- |
| Bun | `>=1.5.0`, from `engines` in `apps/bot/package.json` and `packageManager` in the root `package.json` |
| Git | Required for cloning and installer updates |
| FFmpeg | Required for media conversion features |
| Native build tools | May be needed by dependencies with native binaries |
| WhatsApp account | Required for live use; use an account you control |

The current bot and repository CI runs on Ubuntu with Bun 1.5.0; the website has a separate workflow. Other operating systems, runtimes, and Bun releases are not verified by those jobs. Native modules can require Python, a C/C++ toolchain, or platform-specific packages; check the dependency installation output rather than assuming a host is ready.

## Manual installation

### 1. Install the runtime and package manager

Install Bun 1.5.0 or newer satisfying `engines.bun` and the `packageManager` field in `package.json`, using the official installer, then verify the active runtime:

```bash
curl -fsSL https://bun.sh/install | bash
bun --version
```

If you install bun directly, use the version recorded in `package.json` rather than an unrelated latest release.

### 2. Clone and install dependencies

```bash
git clone https://github.com/naruyaizumi/liora.git
cd liora
bun install --frozen-lockfile
```

`bun.lock` is the committed dependency lockfile. Do not replace it with an npm or Yarn lockfile as part of routine installation.

### 3. Create the environment file

```bash
cp .env.example .env
```

Edit `.env` and review at least:

- `OWNERS`: people allowed to use owner commands.
- `PAIRING_NUMBER`: the WhatsApp number to link when pairing with a code.
- `PAIRING_CODE`: replace the example value with your own 8-character code, or leave it empty to generate one.
- `SELF`: choose whether only owners may use commands.

Keep `.env` private. It is git-ignored and may contain account configuration.

### 4. Start Liora

```bash
bun apps/bot/src/main.ts
```

The `start` script in `apps/bot/package.json` runs `bun src/main.ts`. Bun loads `.env` automatically from the working directory, so run the command above from the repository root to pick up the root `.env`. Alternatively, export the variables into the process environment or configure a service manager to load `.env`.

## Configuration

The complete commented template is [`.env.example`](../.env.example). Bun loads `.env` from the process working directory automatically; the service manager can also provide the variables. Restart the process after changing configuration.

### Environment loading

- Foreground: `bun apps/bot/src/main.ts` from the repository root — Bun loads the root `.env` automatically.
- systemd: use `EnvironmentFile=/absolute/path/to/.env` in the unit.
- The installer's generated run script and service unit load the installation's `.env` file.
- A panel or container must pass the variables explicitly, mount the file, or set the working directory so Bun can load `.env`.

### Variable reference

Boolean settings use lowercase `true` or `false` where the implementation expects them.

| Variable | Default or example | Behavior |
| --- | --- | --- |
| `OWNERS` | Empty | JSON array, comma-separated values, or one owner. Phone numbers should include the country code; WhatsApp JIDs are normalized. Empty disables owner commands. |
| `PAIRING_NUMBER` | Empty | Phone number without `+` or spaces, used for code-based pairing when applicable. |
| `PAIRING_CODE` | Example: `CUMICUMI` | Exactly 8 letters/digits. Empty or invalid values generate a random code. Replace the example value. |
| `SELF` | `false` | `true` restricts commands to owners; owner/admin restrictions still apply in public mode. |
| `WATERMARK` | `Liora` | Text used in notice metadata. |
| `AUTHOR` | `Naruya Izumi` | Author value stored in global configuration. |
| `STICKPACK` | `Liora` | Default sticker pack name. |
| `STICKAUTH` | `© Naruya Izumi` | Default sticker author name. |
| `THUMBNAIL_URL` | Example HTTPS URL | HTTPS thumbnail URL used by notices; invalid or non-HTTPS values fall back. |
| `AUTO_READ` | `true` | Marks incoming messages as read when enabled. |
| `AUTO_READ_STATUS` | `false` | Controls status read handling; works with the message filtering configuration. |
| `AUTO_TYPING` | `true` | Shows a typing indicator while a command runs. |
| `MARK_ONLINE` | `false` | Passed to the Baileys socket as `markOnlineOnConnect`. |
| `BROWSER` | `safari` | `safari`, `chrome`, `macos`, or `windows`; selects the Baileys browser identity. Desktop identities lead to QR linking when no session exists. |
| `SYNC_FULL_HISTORY` | `false` | Requests full history synchronization when enabled. |
| `IGNORE_NEWSLETTERS` | `false` | Ignores newsletter/channel JIDs in the socket configuration. |
| `GROUP_HISTORY_IMPORT` | `false` | Enables automatic group history import in the socket configuration. |
| `STORE_RETENTION_DAYS` | `14` | Age used by message-store pruning; the store also has a row limit. |
| `CALLS_ENABLED` | `false` | Loads the experimental call engine at startup when `true`. |
| `CALL_INCOMING` | `ignore` | `ignore`, `reject`, `owner`, or `accept`; call handling is experimental. |
| `LOG_LEVEL` | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, or `silent`. |
| `LOG_PRETTY` | `true` | `true` for readable logs; `false` for JSON-style output. |
| `BAILEYS_LOG_LEVEL` | `silent` | Baileys library log level. |
| `COUNTRY_CODE` | Empty | Two-letter country code passed to Baileys when present; otherwise the library default is used. |
| `CATBOX_USERHASH` | Empty | Optional Catbox account hash for uploads; empty uses anonymous upload behavior. |
| `LIORA_TMP` | Empty | Temporary root for media workspaces; the system temp directory is used when empty. The directory must exist and be writable. |

`LOG_COLORIZE`, `LOG_TIME_FORMAT`, and `LOG_IGNORE` appear in the example file but are not read by the current implementation. They have no effect.

## Automated installation

Review [`install.sh`](../install.sh) and the modules in [`apps/bot/scripts/shell/`](../apps/bot/scripts/shell/) before running the installer. It can install system packages, clone and check out a revision, install dependencies, write `.env`, and create a service and CLI. Some steps can modify the host and may require elevated privileges.

```bash
# Remote one-liner
curl -fsSL https://raw.githubusercontent.com/naruyaizumi/liora/main/install.sh | bash
```

Or clone the repository and run it locally:

```bash
bash install.sh --help
bash install.sh --pm bun
```

Options include `--dir`, `--version`, `--pm`, `--node`, `--backend`, `--tz`, and `--skip-deps`. The installer can select npm, Yarn, bun, or Bun, but the repository's reproducible development and CI reference is bun with `bun.lock`. Use `--pm bun` when you want to require that choice.

The installer supports systemd, systemd-user, launchd, and a native supervisor where detection permits. A native supervisor is not equivalent to a boot-integrated systemd or launchd service; verify restart and login behavior for your host.

### `bot` CLI

When the installer creates the CLI, common commands are:

| Command | Purpose |
| --- | --- |
| `bot start`, `bot stop`, `bot restart` | Control the installed service. |
| `bot status` | Show service status. |
| `bot log` or `bot tail 100` | Follow or inspect logs. |
| `bot run` | Run in the foreground for pairing and debugging. |
| `bot config` | Edit the installation's `.env` with an available editor. |
| `bot doctor` or `bot health` | Inspect the detected environment and installation health. |
| `bot update [ref]` | Update to a release, branch, or commit using the installer's update path. |
| `bot backup` / `bot restore` | Create or restore an installation backup. |

The CLI is generated by the installer; it is not a package script available after every manual clone.

## Service operation

A minimal hand-written systemd unit can be used as a starting point, but the installer generates a more heavily configured unit. Adjust the user, paths, and Bun executable for your host:

```ini
[Unit]
Description=Liora WhatsApp Bot
Wants=network-online.target
After=network-online.target

[Service]
Type=simple
User=youruser
WorkingDirectory=/path/to/liora
EnvironmentFile=/path/to/liora/.env
ExecStart=/path/to/bun /path/to/liora/apps/bot/src/main.ts
Restart=on-failure
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Then reload systemd and start the unit:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now liora
sudo systemctl status liora
sudo journalctl -u liora -f
```

Do not run a second Liora process against the same authentication or store database while the service is running.

The repository does not include a maintained Docker, PM2, or Pterodactyl configuration. If you use one of those systems, you must provide and verify the configuration yourself; the examples are not supplied by this repository.

## Pairing and first run

When no registered session exists, `apps/bot/src/main.ts` chooses the linking method:

- With `PAIRING_NUMBER` and a non-Desktop browser identity, it requests a pairing code.
- Otherwise, it displays a QR code.

Open WhatsApp on your phone, go to **Linked devices**, and follow the displayed method. An existing session is reused. Do not delete `apps/bot/src/database/session.db` unless you intentionally want to unlink and pair again.

Installations upgraded from the pre-monorepo layout may still keep their databases in `src/database/`; the bot automatically falls back to that location when `apps/bot/src/database/` does not exist. Back up and migrate the files at your convenience.

After linking, try `.menu` or `.help` and `.ping`. Command availability depends on the installed plugins and configuration.

## Troubleshooting

| Problem | Check |
| --- | --- |
| `node: command not found` | Install a compatible Bun version and ensure its executable is on `PATH`. |
| `bun: command not found` | Install or activate bun 1.5.0, or use the installer's package-manager detection. |
| `.env` changes have no effect | Run from the repository root so Bun loads `.env`, or configure the service/environment to load the file explicitly. |
| No QR or pairing code | Check for an existing session, `PAIRING_NUMBER`, browser identity, and startup logs. |
| Media commands fail | Run `ffmpeg -version` as the same user that runs Liora. |
| Native module installation fails | Install the required platform build tools and retry `bun install --frozen-lockfile`. |
| Database is locked | Stop duplicate instances using the same database. Do not delete WAL/SHM files while Liora is running. |
| Authentication fails | Review the linking method and logs. Deleting the auth database requires pairing again. |
| More logs are needed | Set `LOG_LEVEL=debug` or `BAILEYS_LOG_LEVEL=debug`; redact private data before sharing output. |

## Operational responsibilities

You remain responsible for protecting `.env` and `apps/bot/src/database/`, reviewing plugins, keeping one instance per database, making backups, applying updates, and verifying the service after changes. Automation can install and restart components, but it does not transfer those responsibilities to the project or to an AI agent.

<p align="center">
  <a href="#top">Back to top</a>
</p>

