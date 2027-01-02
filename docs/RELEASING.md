# Releasing Liora (prebuilt binaries)

Official releases are built entirely in GitHub Actions. Users installing via
`install.sh` never compile anything.

## Version changes are human-controlled; CI releases them

The version is owned by the maintainer, never by CI. To cut a release:

1. Edit the version in `apps/bot/Cargo.toml` (optionally synchronize
   `Cargo.lock`, `README.md`, and `CHANGELOG.md` with
   `apps/bot/scripts/bump-version.sh <new-version>`) and push to `main`.
2. `.github/workflows/version.yml` detects the version change on `main`,
   validates the `X.Y.Z` format, verifies the version actually changed in that
   push, skips if a release for it already exists (idempotent), then pushes the
   `vX.Y.Z` tag and dispatches `release.yml` on that tag.
3. `release.yml` validates (fmt, clippy, tests), builds the four prebuilt
   targets, and publishes the GitHub release with `SHA256SUMS`.

Safety properties: the workflow never runs on PRs, never edits the version,
never overwrites an existing tag or release (it fails loudly instead), and
never force-pushes. Because pushes made with `GITHUB_TOKEN` do not trigger
other workflows, the tag push alone would not start `release.yml` — the
workflow explicitly runs `gh workflow run release.yml --ref vX.Y.Z`, and
`release.yml` publishes on tag refs for both `push` and `workflow_dispatch`
(a dispatch on a branch remains a dry run that never publishes).

## Manual release (tag-driven)

`.github/workflows/release.yml` builds and publishes on `v*` tags.

## Supported targets

| Platform | Arch | Rust target | Runner | Artifact |
| --- | --- | --- | --- | --- |
| Linux | x86_64 | x86_64-unknown-linux-gnu | ubuntu-22.04 | liora-linux-x86_64.tar.gz |
| Linux | aarch64 | aarch64-unknown-linux-gnu | ubuntu-22.04-arm | liora-linux-aarch64.tar.gz |
| macOS | Intel | x86_64-apple-darwin | macos-13 | liora-macos-x86_64.tar.gz |
| macOS | Apple Silicon | aarch64-apple-darwin | macos-14 | liora-macos-aarch64.tar.gz |

Windows is intentionally not supported.

## Linux compatibility baseline

Linux binaries are built on `ubuntu-22.04` (glibc 2.35), so they run on
Ubuntu 22.04+ and Debian 12+ (both x86_64 and ARM64). SQLite is bundled
(libsqlite3-sys) and TLS is rustls + ring, so no system OpenSSL is linked;
the only system requirement is glibc. macOS binaries target macOS 10.13+
(Intel) and 11.0+ (Apple Silicon) via `MACOSX_DEPLOYMENT_TARGET`.

## How a release is published

1. Maintainer pushes a version tag: `git tag v0.0.2 && git push origin v0.0.2`.
2. The workflow validates (fmt, clippy `-D warnings`, tests), creates a
   **draft** release, builds all four targets with `cargo build --release
   --locked`, smoke-tests the Linux x86_64 and macOS arm64 binaries with an
   offline dry-run, and uploads each `liora-*.tar.gz` plus its `.sha256`.
3. A finalize job builds the consolidated `SHA256SUMS`, verifies every
   artifact has a checksum entry, attaches it, and publishes the release.
4. If any build fails, the release stays a draft — nothing incomplete is
   published. An existing tag's release is never overwritten.

`workflow_dispatch` runs the same builds but never publishes.

## Installer behavior

`install.sh` (default `--mode prod`) detects OS/arch, resolves the matching
artifact from the official latest-release endpoint (or a pinned tag via
`LIORA_RELEASE_TAG`), downloads `SHA256SUMS`, verifies the artifact's SHA-256,
extracts and installs it. Any failure (missing manifest, missing artifact,
checksum mismatch, unsupported platform) aborts with a clear error —
production installs never fall back to compiling. `--mode source` remains the
explicit developer path.

macOS installs use a launchd agent (`~/Library/LaunchAgents/com.liora.bot.plist`);
Linux uses the systemd unit `liora`.
