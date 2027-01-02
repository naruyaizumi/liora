# Releasing Liora (prebuilt binaries)

Official releases are built entirely in GitHub Actions. Users installing via
`install.sh` never compile anything.

## Automatic versioning

`.github/workflows/version.yml` runs on every push to `main` that touches the
bot package (`apps/bot/**`, `Cargo.toml`, `Cargo.lock`) or the release
workflows. It bumps the patch version, synchronizes all version references via
`apps/bot/scripts/bump-version.sh` (`Cargo.toml`, `Cargo.lock`, `README.md`,
`CHANGELOG.md`), commits the bump to `main` as `chore(release): vX.Y.Z`, and
pushes the `vX.Y.Z` tag. The tag push triggers the release workflow below.

Safety properties: it never runs on PRs, skips its own release commits (no
loops), refuses to push a tag that already exists (no release overwrites), and
never force-pushes. A manual bump with an explicit version is possible via
`workflow_dispatch` (input `version`). Note: the commit push requires the
default branch to allow pushes from the workflow's `contents: write` token;
if branch protection blocks it, allow the workflow bot or use a release branch
+ PR instead.

Two details that make this work reliably:

- **Never skips a version.** Before bumping, the workflow checks whether the
  *current* version has a published release (`gh release view vX.Y.Z`). If not,
  it tags/releases that version first, so a version can never advance past an
  unreleased one.
- **Tags pushed with `GITHUB_TOKEN` do not trigger other workflows**, so after
  pushing a tag the workflow explicitly runs `gh workflow run release.yml
  --ref vX.Y.Z`. `release.yml` therefore publishes on tag refs for both
  `push` and `workflow_dispatch`; a dispatch on a branch stays a dry run.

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
