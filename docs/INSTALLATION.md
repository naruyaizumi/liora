<a id="top"></a>

# Installation and operation — Liora WhatsApp bot (Rust)

This guide describes how to install and operate the Liora WhatsApp bot (`apps/bot-rs`),
the canonical and sole bot runtime. The bot is built with Rust and
[whatsapp-rust](https://github.com/oxidezap/whatsapp-rust) 0.9. Start with
[the bot component README](../apps/bot-rs/README.md) for its architecture, commands,
tests, and limitations. Ecosystem-wide identity and principles are in
[PROJECT.md](../PROJECT.md).

## Requirements

| Component | Requirement |
| --- | --- |
| Rust | `>=1.95` with Cargo (only needed when building from source) |
| Git | Required for cloning and updates |
| FFmpeg | Required for media conversion features |
| WhatsApp account | Required for live use; use an account you control |

The bot CI (`rust.yml`) runs on Ubuntu with Rust 1.95. The website has a separate
workflow. Other platforms and toolchains are not verified by those jobs.

## Manual installation

### 1. Install the Rust toolchain (build-from-source path)

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

### 2. Clone and build

```bash
git clone https://github.com/naruyaizumi/liora.git
cd liora
cargo build --release --locked
```

### 3. Create the environment file

Copy the bot's environment template and edit it:

```bash
cp apps/bot-rs/.env.example apps/bot-rs/.env   # or .env at your runtime directory
```

Never commit `.env`. Set `OWNERS` to trusted phone numbers only; owner commands have
substantial host access.

### 4. Start Liora

```bash
cargo run --release
```

On first run, a QR code (or pairing code, if configured) is printed for linking the
WhatsApp account. Do not pair a production account without explicit authorization.

## Configuration

The bot reads standard environment variables (see the component README). Storage is
SQLite and split by design:

- `whatsapp.db` — whatsapp-rust protocol/session state (authoritative, never cached elsewhere).
- `liora.db` — Liora application data (messages, sessions, settings).

Both live under the configured data directory (default `apps/bot-rs/data/` in development).

## Service operation (systemd)

A systemd unit template is provided at `apps/bot-rs/deploy/liora.service.in`. Render it
with the installation directory, binary path, and a dedicated non-root service user, then:

```bash
sudo systemctl enable --now liora
sudo systemctl status liora
sudo journalctl -u liora -f
```

The service runs with `Restart=always`, `KillSignal=SIGTERM`, and journald logging.

## Pairing and first run

Use a controlled test account. Never pair or message through a real account during
development without explicit authorization.

## Troubleshooting

- Build failures: verify Rust `>=1.95` (`rustc --version`) and rerun with `--locked`.
- Database locked: ensure only one bot instance uses a given data directory.
- Connection drops: the transport reconnects automatically; check `journalctl`/logs for
  the disconnect reason before reporting.

## Operational responsibilities

- Keep `.env`, `whatsapp.db`, `liora.db`, backups, and logs protected (non-root service
  user, restrictive permissions).
- Back up both SQLite databases before upgrades; never delete them as part of an update.
- Treat incoming WhatsApp messages as untrusted input; owner commands are strictly
  owner-gated.
