# Rust Identity Transition — Consistency Audit

Status: active surfaces transitioned to the canonical Rust identity. Liora is presented,
documented, installed, built, and maintained as a Rust-native project. The legacy
Bun/Baileys app (`apps/bot`) is retained **only** as the current production deployment
until cutover is explicitly approved.

## Canonical identity

- Canonical application: `apps/bot-rs` (Rust + whatsapp-rust 0.9), to be renamed to
  `apps/bot` only at production cutover (directory swap blocked while `apps/bot` is live).
- Crate/binary: `liora`; systemd service: `liora` (`deploy/liora.service.in`).
- Root workspace: `Cargo.toml` (member `apps/bot-rs`); `cargo test` / `clippy` / `fmt`
  from the repository root.
- Official CI: `.github/workflows/rust.yml`. `ci.yml` is legacy Bun production support.
- Official installation: `apps/bot-rs/install.sh` + `docs/INSTALLATION-RUST.md`.

## Classification of remaining Bun/Node/pnpm/bot-rs references

### 1. Historical / migration provenance (intentionally retained)

- `CHANGELOG.md` and git history — release provenance, never rewritten.
- `docs/architecture/migration-plan.md`, `migration-audit-final.md`,
  `feature-parity-matrix.md`, `whatsapp-rust-evaluation.md`, `storage-design.md`,
  `runtime-design.md` — record of the Bun→Rust migration; describe both runtimes by
  design.
- `apps/bot/` (entire legacy app, its README, `install.sh` at repo root, and the Bun
  sections of `docs/INSTALLATION.md` marked "Legacy path") — production compatibility
  dependency, not a development target.

### 2. Production compatibility dependency (retained until cutover)

- `apps/bot/` source, root `install.sh`, root `.env.example`, `apps/bot/scripts/shell/`
  (systemd rendering), `.github/workflows/ci.yml` (runs Bun checks for the production
  app), root `package.json` / `bun.lock` for the legacy app and website.
- Decommissioning requires a separate, explicitly approved PR after the Rust runtime is
  live-verified.

### 3. Website / functions toolchain (legitimate non-bot Bun usage)

- `apps/website/`, `functions/`, website CI (`website.yml`), `bunfig.toml`, Prettier
  config — the website is an Astro/TypeScript component with its own toolchain; Bun
  references there are accurate and unchanged.

### 4. Obsolete references removed in this transition

- README badge/overview, `AGENTS.md`, `PROJECT.md`, `.github/CONTRIBUTING.md`,
  `.github/PULL_REQUEST_TEMPLATE.md`, `docs/INSTALLATION.md` header,
  `docs/agents/identity/overview.md`, `docs/agents/engineering/stack.md`,
  `apps/bot-rs/README.md` — previously described Bun as the current bot runtime; now
  describe Rust as canonical and Bun as legacy/production-only.
- Workflow renamed `bot-rs.yml` → `rust.yml`; service/binary renamed to `liora`.

## Verification

- `cargo metadata` resolves the root workspace; `cargo test` (96 tests),
  `cargo clippy --all-targets -- -D warnings`, `cargo fmt --check` all pass on the bot.
- Installer test suite (`apps/bot-rs/scripts/test-install.sh`, stub binary, no systemd):
  all checks pass; systemd rendering is validated by template only (no systemd in CI/sandbox).
- No live WhatsApp connection, pairing, or production change performed.
