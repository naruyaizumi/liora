# Changelog

All notable changes to Liora are documented in this file.

# 0.0.2

**Bot Version:** 0.0.2  
**Tag:** `v0.0.2`  
**Scope:** product-grade Rust/shell engineering overhaul and official prebuilt binary distribution for Linux and macOS.

## Added

- Official prebuilt binary distribution via GitHub Actions: Linux x86_64/aarch64 and macOS x86_64/aarch64 (`x86_64-unknown-linux-gnu`, `aarch64-unknown-linux-gnu`, `x86_64-apple-darwin`, `aarch64-apple-darwin`), published on `v*` tags with a consolidated `SHA256SUMS` manifest, immutable-SHA-pinned actions, least-privilege permissions, and no overwrites of existing releases.
- `install.sh` production mode downloads the matching prebuilt artifact, verifies its SHA-256 against the official `SHA256SUMS`, and only then installs; unsupported platforms fail clearly and production installs never silently fall back to source compilation (`--mode source` remains the explicit developer path).
- macOS installation uses a launchd agent; Linux uses a systemd unit.
- `liora --version` / `-V` prints the crate version, and the startup log records it.

## Changed

- Set the bot package version to `0.0.2` and synchronized every authoritative reference (`apps/bot/Cargo.toml`, `Cargo.lock`, README, release docs); the release workflow builds the `v0.0.2` tag.

# 0.0.3
**Bot Version:** 0.0.3  
**Tag:** `v0.0.3`  
**Scope:** automated release.

## Changed

- Automated version bump to `0.0.3` (CI: .github/workflows/version.yml).

# Unreleased

**Bot Version:** 0.0.2

## Added

- Human-controlled releases: `.github/workflows/version.yml` never edits the version. When a maintainer pushes a version change in `apps/bot/Cargo.toml` to the default branch, CI validates it, pushes the `vX.Y.Z` tag, and dispatches `release.yml` on that tag (tag pushes from `GITHUB_TOKEN` don't cascade), which publishes the prebuilt binaries and `SHA256SUMS`. Idempotent, never overwrites existing tags/releases. `apps/bot/scripts/bump-version.sh` is a maintainer helper to synchronize `Cargo.lock`, `README.md`, and `CHANGELOG.md`.

**Scope:** CI, release automation, tooling compatibility, and the public website experience.

## Added

- Rebuild the website around the “Where Automation Evolves.” identity with light and dark editorial design systems and self-hosted fonts.
- Add source-aligned Product, Ecosystem, and Project destinations with explicit Available, In Development, Experimental, and Planned states.
- Add an accessible interactive message-flow explorer, build-time GitHub project activity with offline fallback, and a regenerated Open Graph identity.
- Introduce the Signal Wilds pixel-art identity, original Path logo variants, Lio sprite mascot, lazy isometric hero, and responsive light/dark themes.
- Add normalized GitHub activity visualizations with optional Cloudflare Pages Functions, KV caching, signed webhook refresh, stale fallback, and freshness metadata.
- Add dedicated ranked search and safe developer playgrounds with real Canvas dithering, static-only plugin checks, and a local `example-ping` simulation.
- Regenerate the social card and public brand assets for the current pixel-world identity.

## Dependencies

- Add website-only MiniSearch, Three.js, Cheerio, Playwright, axe, Three.js types, and Cloudflare Workers types for the implemented rendering, search, and verification boundaries.

## Fixed

- Restored compatible TypeScript tooling and Bun setup in CI and release jobs.
- Generate coverage summaries from Bun's LCOV output and correct the website artifact path.
- Correct narrow-screen navigation and headline overflow, icon-only search labeling, and deterministic Escape handling in website search.
- Prioritize environment documentation over incidental `env` substrings and add exact-phrase, prefix, fuzzy, intent, and anchored-result search coverage.
- Correct live-data activity list semantics, chart accessibility, dynamic mobile styles, remote avatar failures, and mascot overlap at responsive breakpoints.
- Preserve valid keyboard-discovery suffixes after a mismatched mascot sequence input.

## Changed

- Set the bot package version to `0.0.1`; the release workflow uses the `v0.0.1` tag when a release is created.
- Retain Astro, Notion ingestion, documentation routes, and Pagefind while adding MiniSearch ranking and optional server-side GitHub synchronization.
- Include root `functions/**` in website workflow path triggers and strict type checks.

# CI and Tooling Changelog

**Date:** 2026-12-28  
**Bot Version:** Unchanged (12.0.0-rc.2)  
**Scope:** GitHub Actions, tests, administrative scripts and package management.

## Added

- Test suite with Vitest in `tests/unit`, `tests/integration` and `tests/regression`.
- CI jobs for static checks, tests on Node.js 22, 24 and 26, ShellCheck, actionlint, zizmor, dependency review, OSV-Scanner and Gitleaks.
- OpenSSF Scorecard workflow and an SPDX software bill of materials on releases.
- `scripts/` for CI reports, release notes, the token badge and the webhook sender.

## Changed

- All workflows use pnpm 11 and the committed lockfile. Actions are pinned to commit SHAs.
- Installer modules moved from `src/lib/shell/` to `scripts/shell/`.
- Releases run the tests first. Versions with a suffix such as `-rc.2` are marked as pre-releases.
- `engines.node` is now `>=22.24.0 <27`.

## Fixed

- The event engine now forwards the additional events declared by the custom Baileys build.
- Lint errors, mainly errors rethrown without their cause.

## Compatibility Notes

- Run `pnpm install` once and commit `pnpm-lock.yaml` before the first CI run.
- Ten advisories from `link-preview-js` through `cheerio` are accepted until 2027-03-31 in `osv-scanner.toml`.

# Core Refactor Changelog

**Date:** 2026-12-27  
**Bot Version:** Unchanged (12.0.0-rc.2)  
**Scope:** Core module layout, plugin removal, media conversion and post-audit fixes.

## Summary

`lib/core` is now split into `socket/`, `message/` and `store/` with single-word file names. Five rarely needed plugins are removed, and the issues confirmed by the audit are fixed.

## Changed

### Module Layout

| Previous path | New path |
| --- | --- |
| `connection.js` | `socket/lifecycle.js`, `plugins.js` |
| `socket.js` | `socket/client.js` |
| `socket-config.js` | `socket/options.js` |
| `events/index.js` | `socket/events.js` |
| `store/store.js` | `socket/groups.js` |
| `messaging.js` | `socket/send.js` |
| `smsg.js` | `message/wrap.js` |
| `message.js` | `message/prototype.js`, `message/quoted.js`, `message/actions.js`, `message/shared.js` |
| `events/inbound.js` | `message/filter.js` |
| `store/db.js` | `store/database.js` |
| `store/state.js` | `store/records.js` |

All paths are relative to `src/lib/core/`. Exported names are unchanged.

### Media Tools

- `.to ptv`, `.to gif` and `.to viewonce` send the original buffer with the matching flag, without FFmpeg conversion.
- A real `.gif` file is still converted to MP4 for `.to gif`.
- For video input, these three options accept MP4 only.
- `.to viewonce` keeps the original audio format.

## Removed

- `.send`: poll, event, contact, location, scheduled, status and group status commands.
- `.assign`: chat assignment commands.
- `.biz` / `.business`: business profile, catalog, order, quick reply and quota commands.
- `.username`: username commands.
- `.label`: label commands.

The underlying socket helpers, event handling and label storage remain available to other plugins. `.msg` and `.chat` are unchanged.

## Fixed

- Shutdown now waits up to 10 seconds for running commands, then runs each plugin's `cleanup()` before closing the store.
- Only the first entry of an array `customPrefix` was matched. All entries now work, and string entries must appear at the start of the message.
- Command patterns with the `g` flag matched only some of the time.
- `m.download()` had no size limit. It now returns an empty buffer for media over 100 MB.

## Compatibility Notes

- Delete the previous core files after copying the new ones.
- Update any custom plugin or `lib` file that imports an old `#core/` path.
- Delete `tool-send.js`, `owner-assign.js`, `owner-business.js`, `owner-username.js` and `owner-label.js`.
- No database migration or new environment variable is required.

## Testing Status

- Automated tests passed on Node.js 22 with Baileys 7.3.0 and the WhatsApp network simulated.
- These changes have not been verified on a live account.

# Core Engine Changelog

**Date:** 2026-12-26  
**Bot Version:** Unchanged (12.0.0-rc.2)  
**Scope:** Core engine, storage, events, identity and plugins. Upgrades Baileys from 7.2.4 to 7.3.0.

## Summary

Liora now keeps its own persistent message store, handles every Baileys 7.3.0 event through a single engine, and supports group, community, call and WhatsApp Business features. Several upload, crash and message-resending bugs are fixed.

## Added

### Engine

- Persistent store on `node:sqlite` (`src/database/store.db`), separate from the session database. It backs `getMessage`, names, contacts, chat state, labels, reactions, receipts and poll votes.
- Event engine that registers all 36 events once. Plugins can hook any of them through `handler.events`.
- `lib/core/socket-config.js`: socket options built from the environment, with retry and scheduled-message caches that persist across restarts.
- Auto-read and typing presence.
- Owner configuration by phone number, with phone number, JID and LID resolution.
- Message methods on `m` and `m.quoted`: react, edit, pin, unpin, keep, star, read, played, vote, RSVP and add poll option.
- Socket helpers for polls, events, contacts, locations, status, group status and chat management.

### Commands

- `.g` / `.group`: now covers settings, members, join requests, invites, picture, history sharing, creation and leaving.
- `.g dl`: deletes messages from regular members when Liora is a group admin.
- `.community` / `.cm`: community management.
- `.call`: voice, video, group calls, call links, media playback and announced recording (owner only).
- `.msg` and `.send`: message actions, polls, events, contacts, locations, scheduled and status messages.
- `.chat`, `.biz`, `.label`, `.username`, `.assign`: chat management and WhatsApp Business features (owner only).

## Changed

- Commands run at most once per message, including after a restart. Stale redelivered messages are ignored.
- Incoming messages are marked as read by default.
- Quoted and downloaded media are size-checked before download. `.play` streams audio to disk.
- `.ht` / `.hidetag` keeps the original file name, type and media kind.
- Downloader API requests time out after 30 seconds.
- A logout, ban or replaced session now exits with code 78.
- Dependencies: `baileys` 7.3.0 (pinned), `link-preview-js` ^4.0.4. New: `baileys-voip` 0.1.3 and `node-datachannel` 0.33.7.

## Fixed

- `.tourl` failed with "Expected the input argument to be of type Uint8Array or ArrayBuffer, got string".
- Bot messages deleted from the phone could be sent again.
- `getMessage` returned nothing, so retry requests for older messages failed.
- An unsent permission notice or error reply could shut down the bot.
- After a terminal disconnect, the process could stay running without a connection.
- Quoted media in groups lacked the sender in its key, which broke re-upload and deletion.
- Captioned documents and video notes could not be uploaded or downloaded.
- Hidetag rejected PDF, ZIP and text files.
- `.file s` rejected text and captioned documents and could leave a partly written file.
- Plugin reloads could overlap or fail silently.

## Security

- Community actions require admin rights in the community itself, not only in one of its groups.
- Each group subcommand enforces its own member, admin, bot-admin or owner requirement.
- The message store is created with `600` permissions.

## Compatibility Notes

- Back up `src/database/` before updating, and add `src/database/store.db*` to `.gitignore`.
- Run `npm install` after updating.
- Set `OWNERS` to phone numbers with country code. Existing LID entries still work.
- Add `RestartPreventExitStatus=78` to the systemd service.
- Set `AUTO_READ=false` to stop sending read receipts.
- Calls require `CALLS_ENABLED=true` to handle incoming calls, and FFmpeg with `libx264` for video.
- New variables: `AUTO_READ`, `AUTO_READ_STATUS`, `AUTO_TYPING`, `MARK_ONLINE`, `SYNC_FULL_HISTORY`, `IGNORE_NEWSLETTERS`, `GROUP_HISTORY_IMPORT`, `STORE_RETENTION_DAYS`, `CALLS_ENABLED`, `CALL_INCOMING` and `COUNTRY_CODE`.

## Known Limitations

- One group call rings at most 31 people. In larger groups, mention who to ring.
- Group reports require Baileys 7.3.0 or newer.
- Features documented upstream but not released in 7.3.0, such as chat themes, chat notes and label reordering, are not included.
- The unit of catalog product prices is unverified.

## Testing Status

- Automated tests on Node.js 22 used Baileys 7.3.0 with the WhatsApp network simulated, and a stand-in engine for calls.
- Not tested on Node.js 26.
- On a live account, only `.call` errors have been reported. The latest fixes for group ringing and re-ringing are not yet confirmed there.

# Media Pipeline Changelog

**Date:** 2026-12-23
**Bot Version:** Unchanged
**Scope:** Media download, conversion and upload, plus plugin reload. Command names are unchanged.

## Summary

Media is now processed through temporary files instead of being held in memory wherever possible, and heavy jobs run through bounded queues. The goal is a lower and more predictable memory footprint.

## Changed

- **Streaming downloads:** WhatsApp media and link downloads used by `.s`, `.to` and `.tourl` are written directly to disk.
- **Strict job ordering:** `.s` and `.to` jobs run one at a time, with only one FFmpeg process active. Up to 20 jobs may wait in the queue.
- **Upload queue:** `.tourl` uses its own queue (one active, up to 20 waiting), and uploads are read from disk, including during provider fallback.
- **Lazy loading:** `node-webpmux` and `file-type` are imported on first use.
- **FFmpeg runner:** decoder and filter threads are limited, x264 lookahead is reduced, and only the last 4 KB of error output is retained.

## Added

- `sock.downloadToFile(message, file, maxBytes)`.
- `m.saveTo(file, maxBytes)` and `m.media`, also available on `m.quoted`.
- `lib/converter.js`: `runJob`, `withWorkspace`, `saveTo`, `sniff`, `findMedia` and `createLimiter`. Converters accept a Buffer, stream or file path, with an optional `output` path.
- `safeFetch`: new `file` option for streaming to disk.
- Optional `LIORA_TMP` environment variable for the location of temporary files.
- `SIGHUP` handler in `main.js`: `systemctl reload` now reloads plugins without restarting the process.

## Fixed

- The `safeFetch` total deadline now covers all redirects instead of restarting on each one.
- Media lookup no longer picks up attachments from a nested quoted message.
- A failed download of embedded sticker audio no longer aborts sticker creation.

## Limits

- `.tourl` now rejects media larger than 100 MB.
- Streamed media and link downloads in `.s` time out after 180 seconds.
- Upload fallback stops trying new providers after 180 seconds.

## Security

- FFmpeg input is restricted to the `file` protocol.
- `safeFetch` opens a new connection for every request, so the destination address is always checked.

## Compatibility Notes

- `m.download()` and `sock.downloadMedia()` still return a Buffer.
- Converter functions still return a Buffer when no `output` path is given.
- `uploader()` and `uploader1`..`uploader13` accept either a Buffer or a file path.

# Shell Installer Changelog

**Date:** 2026-12-21  
**Bot Version:** Unchanged  
**Scope:** Changes are limited to scripts in `src/lib/shell/`. No bot application code was modified.

## Summary

The installer and `bot` CLI have been rewritten to support a much wider range of environments. Users are no longer restricted to Yarn, Node.js installations managed by nvm, or root access. Existing installation commands remain fully supported.

## User-Facing Changes

### Package Manager Flexibility

- Supports npm, Yarn (Classic and Berry), pnpm, and Bun.
- Automatically selects a package manager based on the `packageManager` field in `package.json`, followed by lockfile detection and available installations. Can be explicitly overridden using `--pm` or `LIORA_PM`.
- If the required package manager is unavailable, the installer attempts to enable it through Corepack or install it globally using `npm -g`. Falls back to npm if both methods fail.
- Repositories without a compatible lockfile now generate a warning instead of terminating the installation.

### Flexible Node.js Versions and Installation Sources

- Accepts any Node.js version. Requirements specified in `engines` are treated as warnings rather than installation blockers.
- Detects Node.js installations from PATH, nvm, fnm, Volta, asdf, mise, n, nodenv, Homebrew, and Termux.
- If Node.js is not installed, the installer offers to install it through the system package manager.
- Node.js flags are individually validated before use, preventing older versions from crashing due to unsupported flags.

### Cross-Platform Support

- Supported system package managers: apt, dnf, yum, apk, pacman, zypper, xbps, brew, and pkg (Termux and FreeBSD).
- Root access is no longer required. Regular users receive a user-level installation under `~/liora`.
- Automatically selects the appropriate service backend:
  - systemd (system-level or user-level services)
  - launchd (macOS)
  - Built-in supervisor for Termux, WSL, Git Bash, containers, and iSH.
- Timezone and memory limits are detected from the host system instead of being hardcoded to `Asia/Jakarta` and `192M`.

### New Features

- **Non-interactive installation:** All prompts can be configured through environment variables. Example: `LIORA_PAIRING_NUMBER=628xxx bash install.sh --yes --pm pnpm`. See `bash install.sh --help` for available options.
- **New CLI commands:**
  - `bot doctor`: Displays detected environment information and performs health checks.
  - `bot repair`: Re-detects Node.js and regenerates the service configuration. Useful after switching Node.js versions.
  - `bot run`: Runs Liora in the foreground for pairing and debugging.
  - `bot deps`: Reinstalls Node.js dependencies.
  - `bot update latest|main|<version>|<sha>`: Updates Liora without an interactive menu.
  - `bot uninstall`: Removes the service and the `bot` command.
- Existing `.env` configuration can be reused during reinstallation.
- Service configurations are automatically regenerated after updates if the entry file or Node.js executable path changes.
- **Termux integration:** Supports `termux-wake-lock` and Termux:Boot scripts (requires the Termux:Boot application).

## Bug Fixes

- Fixed raw ANSI escape sequences being displayed in the "Installation Complete" screen instead of colored output.
- Empty `PAIRING_NUMBER` values are now correctly rejected during configuration validation.
- `bot update` no longer incorrectly treats untracked files as local modifications.
- Existing installations are automatically restored if cloning fails during reinstallation.
- Missing `ffmpeg` packages in certain distribution repositories (such as RHEL) no longer cause the entire installation to fail.
- Pairing codes are now validated to ensure they contain exactly eight alphanumeric characters.
- `.env` values are safely quoted, preventing characters such as `'`, `$`, and `"` from corrupting configuration files.
- Backup files are now created with `600` permissions to protect their contents, including `.env` credentials.

## Compatibility Notes

- All existing commands remain available: `bot start`, `stop`, `restart`, `status`, `log`, `tail`, `config`, `update`, `version`, `backup`, `restore`, `clean`, `stats`, `health`, and `monitor`.
- Default paths for root installations remain unchanged: `/root/liora`, `/root/liora_backups`, and `/usr/local/bin/bot`.
- Newly generated `.env` files no longer contain comments or blank lines.
- A new `core.sh` module has been introduced. Ensure all seven shell script files are committed to the repository.
- Existing installations continue using their previously installed module copies until `install.sh` is executed again.

## Testing Status

- Tested on Linux (Ubuntu 24.04), covering installation, startup, automatic restart after crashes, shutdown, updates, rollback, backups, non-root installation, and Node.js installations outside PATH.
- systemd service rendering (versions 219, 245, and 255, including user-level mode) and launchd plist generation have been verified, but not executed on their respective native platforms.
- Termux, macOS, Windows (Git Bash/WSL), and iSH have not yet been tested on actual devices. Community testing and feedback are welcome. Please open an issue and include the output of `bot doctor`.

## Applying This Update

**Fresh installation:**

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/naruyaizumi/liora/main/src/lib/shell/install.sh)
```

**Existing installations:**

Run the installer again. It will offer to reuse the existing `.env` configuration and move the previous installation into a backup directory.

## [12.0.0-rc.2] - 2026-12-21

### Added

- **Media tools plugin** (`plugins/tools/to`, command `.to` / `.tool`)
  - `ptt`: audio or video to voice note (Opus/OGG)
  - `mp3`: audio or video to MP3
  - `ptv`: video to video note (center-cropped square, up to 60 s)
  - `gif`: video or GIF to silent looping MP4 sent with `gifPlayback` (up to 10 s)
  - `viewonce`: resend an image, video or audio as view once
  - `media`: resend a file as regular media instead of a document; the real type is detected with `file-type`, WebP becomes a sticker, GIF becomes a gif video, non-MP4 video is converted to MP4, anything else stays a document with its original file name
  - `get`: download and resend any media, from a replied message (group stories included) or from a link, CDN URLs included
- **Channel target for the story plugin** (`.st` / `.story` / `.sw`): the target is picked from a channel link (`whatsapp.com/channel/...` or `channel_status/...`), a `@newsletter` JID, or the channel the command is used in. Requires `sock.newsletterSendStatus` (see Known limitations).
- `lib/converter.js`: new `toMp3`, `toMp4`, `toGif` and `toPtv`; `toOpus` now accepts audio or video input.
- `lib/fetch.js` (`safeFetch`): result now also carries `fileName` (from `Content-Disposition` or the final URL path), `url` (after redirects) and `headers`; new optional `deadlineMs` for a total download time limit.

### Changed

- `lib/sticker.js` merged into `lib/converter.js`. All FFmpeg-based conversion (stickers, Opus, MP3, MP4, GIF, video note) now shares one runner with temp-file handling, timeout, and a clear `FFmpeg is not installed` error.
- Story plugin (`plugins/owner/story`): accepted content is limited to image, video, voice note and text. Text uses a black background. Audio is converted to Opus (voice note) when it is not already Opus/OGG.
- Story plugin: the viewer list for personal status is built from known contacts plus the participants of every group the bot is in (phone-number JIDs only, cached for 10 minutes) and sent with `broadcast: true`.
- `.play`: audio is now sent as a voice note (Opus, `ptt`) instead of an MP3 file, with no duration cap and a 90 s download timeout.

### Fixed

- Personal story was accepted by WhatsApp but never reached anyone because `statusJidList` was empty or held LID JIDs.
- Replying to a group story with a media command failed with "Reply to a media message": the media is wrapped inside the status message and is now found at any nesting depth and downloaded through Baileys.
- Sound stickers keep their sound when the pack name or author is changed.
- Removed unused variables in `.play`.

### Security

- `.to get` downloads through `safeFetch`: private, loopback and link-local addresses are refused (checked on every redirect and again at connect time), URLs with credentials and non-HTTP(S) schemes are refused, downloads are capped at 100 MB and 3 redirects, with a 30 s idle timeout and a 180 s total deadline.

### Migration

- Replace every `#lib/sticker.js` import with `#lib/converter.js`. Existing exports (`sticker`, `toWebp`, `imageToWebp`, `videoToWebp`, `addExif`, `toOpus`) keep the same names and behavior; `toOpus` still defaults to 30 s, pass `maxSeconds: 0` for no limit.
- FFmpeg must be installed with `libopus`, `libmp3lame`, `libx264` and `libwebp`.
- Install `audio-decode` if voice notes should show a waveform. Baileys only generates it when that package is present, otherwise the bubble shows a flat line.

### Known limitations

- Channel status is not part of official Baileys 7.2.4. The story plugin calls `sock.newsletterSendStatus(jid, content, opts)` and refuses to run when that function is missing, so nothing is posted to the channel feed by mistake. Posting also requires the account to be an admin of a channel that has channel status enabled, and only text, image and video are supported. If WhatsApp does not answer within 20 s the command stops with an error.
- View once supports image, video and audio only; WhatsApp has no view-once text.
- Voice note stories are limited to 30 s.

## [12.0.0-rc.1] - 2026-12-19

Liora is back in active maintenance after about nine months. This is a **major release with breaking changes**: the runtime moves from Bun to Node.js, and a large part of the custom code was replaced by what Baileys 7.2.x now provides natively. Commands and the user-facing look stay the same as Liora 11.

### Highlights

- Runs on **Node.js 26 (LTS)** instead of Bun.
- Built on **Baileys 7.2.x** (7.2.2 or newer, 7.2.4 recommended): native connection lifecycle and reconnect, official SQLite auth state, native interactive messages.
- More than 1,900 lines of custom code removed (custom auth, `mod.js`, message queue and chat store), and the group cache is now bounded.
- Stickers: video up to 30 seconds, stickers with sound, and 13 upload servers with automatic fallback.
- No visible UI change: command names and replies are unchanged.

### Breaking changes

1. **Node.js 26 or newer is required.** Bun is no longer supported. `bun run --smol` is gone, and `.env` is no longer loaded automatically: start with `node --env-file=.env src/main.js`. Remove `trustedDependencies` from `package.json`.
2. **You must pair again.** The custom SQLite auth (`src/lib/core/auth/`, the `#auth` import) is replaced by Baileys' `useSqliteAuthState`. The new database is `src/database/session.db`; the old `auth.db` is not read.
3. **`sock.client` and `mod.js` are removed.** Plugins must call `sock.sendMessage` with native `interactive` content (see the migration table below).
4. **Removed socket helpers:** `sock.getChat`, `sock.setChat`, `sock.loadMessage`, `sock.pushMessage`, `sock.processMessageStubType` and `sock.downloadM`. New helpers: `sock.getGroup`, `sock.peekGroup`, `sock.getName` and `sock.downloadMedia`.
5. **`createReloadHandler(saveCreds)`** no longer takes connection options, and `reloadHandler(true)` no longer recreates the socket: it calls `disconnect()` then `connect()` on the same socket.
6. **`m.text` for button and list replies now returns the button id**, via `getInteractiveResponse`. Before, some replies returned the display text.
7. **`lib/uploader.js`** is table-driven. `uploader(buffer, preferredId)` returns `{ success, url, provider, attempts }`; `uploader1`..`uploader13` return the URL or throw.
8. **Baileys 7.2.4 rejects `buttonsMessage`.** Content with `buttons`, `buttonId`, `buttonText`, `headerType` or `templateButtons` fails with a 400. Use `interactive` or `replyButtons`.

### Added

- **Pairing code** is requested from the `qr` event, so it no longer depends on a fixed 3 second wait, and the `PAIRING_CODE` value is passed through.
- **Native reconnect:** `autoConnect: false` with `sock.connect()` after handlers are attached, and Baileys' own reconnect policy.
- **Group cache** (`store.js`): lazy, bounded (100 groups, 1 hour), with in-flight request merging and event-driven refresh. It also backs Baileys' `cachedGroupMetadata`.
- **Handler:** every message in a `messages.upsert` batch is processed; `append` messages are handled only when younger than 120 seconds.
- **Stickers** (`lib/sticker.js`, `maker-sticker`):
  - local FFmpeg only, 512 px output, adaptive size and quality;
  - video and GIF up to 30 seconds;
  - `.s` on a video keeps its audio as sticker sound;
  - send audio first, then an image or video with caption `.s` while replying to the audio;
  - `.s <audio url>` on an image or video, or `.s <image url> <audio url>`;
  - `.s` on a sticker with sound keeps the sound;
  - file type detected with `file-type`.
- **`lib/safe-fetch.js`:** SSRF-safe downloads for user-supplied URLs.
- **Upload servers** (`lib/uploader.js`): Catbox, Uguu.me, Qu.ax, Put.icu, Tmpfiles, Videy, GoFile, tfLink, Tempfile.online, Filebin, Tempfile.org, Biohost and Temp.sh. Servers that failed recently are tried last, and every failure reason is shown to the user.
- Optional `CATBOX_USERHASH` for networks where Catbox refuses anonymous uploads.
- Disconnect logs now include the reason code and who closed the connection (`local`, `server` or `transport`).

### Changed

- **`socket.js`** shrinks from 341 to 60 lines: JID decoding uses `jidNormalizedUser`, media download uses `downloadMediaMessage` with `reuploadRequest`, and the disappearing-message timer is read from the replied message.
- **`message.js` and `smsg.js`** use Baileys helpers (`getContentType`, `isJidGroup`, `isJidNewsletter`, `getInteractiveResponse`), and the custom `messages.delete` emit was dropped.
- **Five plugins** moved from `sock.client` to native Baileys messages: `tool-tourl`, `group-settings`, `tool-stalk`, `downloader-ytplay` and `downloader-download`.
- **Albums** are sent with the official `generateWAMessageFromContent`, `generateWAMessage` and `relayMessage` functions, because the native `album` option did not group photos reliably in private chats.
- **Handler errors** are caught and logged with the plugin name instead of stopping the process.
- `syncFullHistory` is now `false`.
- Dynamic imports use `pathToFileURL`, and the plugin directory is resolved with `import.meta.dirname`.
- The Tmpfiles link is always a direct `/dl/` link, and the upload server list is generated from the provider table.

### Removed

- Custom auth state: `auth.js`, `core.js` and the auth `config.js`, about 850 lines.
- `mod.js` (767 lines), the custom reconnect machinery in `connection.js`, and the message queue and chat store in `socket.js` and `store.js`.
- `async-mutex` and `p-queue`, when nothing else imports them.
- The third-party sticker conversion API for video. Conversion is now fully local.
- Upload servers 0x0.st (uploads disabled by the operator) and Litterbox (consistently failing).
- The view-once reader (`tool-readviewonce`) is disabled. WhatsApp no longer includes the media key when a view-once message is replied to.

### Fixed

- Media in group messages was not detected when a sender key distribution message came first, so downloads failed.
- `quoted.fromMe` was false for the bot's own messages in LID groups.
- Only the last message of a `messages.upsert` batch was processed, so messages were lost after reconnects.
- Group admin checks missed members listed by `lid` or `phoneNumber`.
- `getName` returned the group JID instead of the subject, because `setChat` never existed.
- Plugin errors were silent. They are now logged.
- `tool-tourl` left the loading indicator on, and `downloader-ytplay` logged errors in a format the logger ignored.
- `group-settings` could not target members by number (an unawaited LID lookup).
- `timestamp.connect` was overwritten on every connection update.
- `badSession` (500) was reported as "Session invalid"; only 401 is now, and 440, 403 and 411 get their own messages.
- Re-creating a sticker from a sticker with sound dropped the sound.

### Security

- User-supplied URLs are checked before download: private, loopback, link-local and metadata addresses are refused (re-checked on redirects and at connect time), credentials in URLs are refused, and size and time are capped.
- The old auth store's 7-day cleanup could delete unused pre-keys and identity keys. The official store has no such rule.
- Uploads use an honest `User-Agent` instead of browser-impersonating headers.

### Known limitations

- Reading view-once media is not possible at the moment.
- Stickers longer than 10 seconds are outside WhatsApp's documented sticker-pack limits. Test them on your clients.
- Filebin, Tempfile.org, Biohost and Temp.sh links are not confirmed direct links, so they are only used when selected manually.
- Some hosts block datacenter IPs; the error shown to the user names the server and the reason.
- `sharp` is no longer installed by Baileys. Install it for image thumbnails and sticker pack previews.
- FFmpeg must be installed on the host.

### Sources

Baileys documentation and release notes:

- [Migration to 7.1.0: Baileys is back](https://baileys.wiki/migration/v7-1-0) (`autoConnect`, `connect`, `disconnect`, SQLite auth state)
- [Release 7.1.1](https://baileys.wiki/release-notes/v7-1-1) (albums, lighter install, `sharp` no longer bundled)
- [Release 7.2.0](https://baileys.wiki/release-notes/v7-2-0) and [migration](https://baileys.wiki/migration/v7-2-0) (interactive messages, message secrets, `downloadMediaMessage` reupload)
- [Release 7.2.1](https://baileys.wiki/release-notes/v7-2-1), [7.2.2](https://baileys.wiki/release-notes/v7-2-2) (stickers with sound, album fix), [7.2.3](https://baileys.wiki/release-notes/v7-2-3) and [7.2.4](https://baileys.wiki/release-notes/v7-2-4) (`buttonsMessage` retired, `node:sqlite`)
- [Connection lifecycle](https://baileys.wiki/concepts/connection)
- [Pairing code](https://baileys.wiki/authentication/pairing-code) and [session management](https://baileys.wiki/authentication/session-management)
- [Events](https://baileys.wiki/concepts/events) (iterate over every message in `messages.upsert`)
- [Socket config](https://baileys.wiki/concepts/socket-config) and [data store](https://baileys.wiki/concepts/data-store)
- [Buttons and interactive messages](https://baileys.wiki/messaging/interactive-messages) and [media messages](https://baileys.wiki/messaging/media-messages)

Related issues and references:

- [Baileys #2930: view-once media no longer delivered to linked devices](https://github.com/WhiskeySockets/Baileys/issues/2930)
- [Baileys #2932: sound stickers arrive without their audio field](https://github.com/WhiskeySockets/Baileys/issues/2932)
- [Node.js release schedule](https://nodejs.org/en/about/previous-releases)
- Upload server documentation: [Uguu.me](https://uguu.me/api.html), [tfLink](https://tmpfile.link/), [Tempfile.online](https://tempfile.online/api/), [Filebin](https://filebin.net/api), [Tempfile.org](https://tempfile.org/api), [Biohost](https://biohost.app/api-docs), [Temp.sh](https://temp.sh/)
