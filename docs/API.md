<a id="top"></a>

# Internal APIs and utilities

<div align="center">

[![EN](../.github/assets/badge-lang-en.svg)](API.md)
[![ID](../.github/assets/badge-lang-id.svg)](API.id.md)

</div>

<img src="../.github/assets/readme-signal.svg" alt="" width="100%">

Liora does not expose a public HTTP API or a stable plugin SDK. This document records the internal JavaScript interfaces that are present in the current source tree. Treat these modules as implementation details: verify signatures against the source and installed dependencies before changing or extending them.

There is no `#lib/api/*` namespace in the current repository. Import aliases are declared in `package.json`:

- `#core/*` maps to `apps/bot/src/lib/core/*`.
- `#lib/*` maps to `apps/bot/src/lib/*`.

## Network and upload helpers

### `apps/bot/src/lib/fetch.ts`

```javascript
import { isBlockedAddress, safeFetch } from "#lib/fetch.js";
```

| Export | Interface |
| --- | --- |
| `isBlockedAddress(address)` | Returns whether an IP address is in the blocked private/loopback/link-local ranges. |
| `safeFetch(rawUrl, options)` | Downloads an HTTP(S) URL with redirect, address, timeout, and size checks. |

`safeFetch` options are:

| Option | Default | Behavior |
| --- | --- | --- |
| `file` | unset | Write the response to this path instead of returning a buffer. |
| `maxBytes` | `25 * 1024 * 1024` | Maximum response size. |
| `timeoutMs` | `20_000` | Per-request timeout. |
| `deadlineMs` | `0` | Optional overall abort deadline; `0` disables it. |
| `allowPrivate` | `false` | Allows private addresses when explicitly set to `true`; use cautiously. |

It permits only HTTP(S), rejects URLs containing credentials, follows at most three redirects, and checks addresses again during redirects and connection setup. The result contains `size`, `contentType`, `headers`, `url`, and `fileName`, plus either `buffer` or `file`.

```javascript
const result = await safeFetch("https://example.com/file.bin", {
    maxBytes: 1024 * 1024,
    timeoutMs: 10_000,
});

if (result.buffer) {
    // result.buffer is a Buffer when no file option was supplied.
}
```

Do not replace this helper with an unrestricted `fetch` when handling untrusted URLs.

### `apps/bot/src/lib/uploader.ts`

```javascript
import { providers, upload, uploader } from "#lib/uploader.js";
```

- `providers` is the current provider table.
- `upload(input, id)` uploads with one provider ID and returns the resulting URL string, or throws.
- `uploader(input, preferred?)` tries the preferred provider and eligible fallbacks. It returns `{ success, url, provider, attempts }`.
- Input can be a file path, `Buffer`, `Uint8Array`, or `ArrayBuffer`.

Current provider IDs are Catbox, Uguu, Qu.ax, Put.icu, Tmpfiles, Videy, GoFile, tfLink, Tempfile.online, Filebin, Tempfile.org, Biohost, and Temp.sh. Some providers accept only images or video. These are third-party services with independent availability, privacy, and retention terms.

```javascript
const result = await uploader(imageBuffer);
if (!result.success) {
    // Inspect result.attempts for provider errors.
}
```

`CATBOX_USERHASH` optionally associates Catbox uploads with an account. Do not describe uploaded content as private or permanently retained.

## Media and workspace helpers

### `apps/bot/src/lib/converter.ts`

| Export | Purpose |
| --- | --- |
| `createLimiter(concurrency, maxPending)` | Creates an async task limiter with an optional waiting-queue bound. |
| `withWorkspace(task)` | Creates a temporary workspace, passes its path to `task`, and removes it afterward. |
| `runJob(task)` | Runs a task through the shared serialized job limiter and workspace. |
| `saveTo(data, file, maxBytes)` | Writes a Buffer or stream to a file with a size limit; defaults to 100 MiB. |
| `sniff(file)` | Uses `file-type` to inspect a file. |
| `toOpus`, `toMp3`, `toMp4`, `toGif`, `toPtv` | FFmpeg-based audio/video conversions. |
| `toWebp`, `imageToWebp`, `videoToWebp`, `addExif`, `sticker` | Sticker and image metadata/conversion helpers. |

FFmpeg must be installed and available to the process. Conversion functions use temporary workspaces and process limits; callers should still handle errors and avoid unbounded input.

## Downloader helpers

### `apps/bot/src/lib/downloader.ts`

`ext(text)` recognizes supported URL patterns and returns `{ type, url }` or `null`. The current type keys are `tt`, `ig`, `pin`, `fb`, `tw`, `vd`, `th`, `mg`, `sc`, `sp`, `yt`, `sf`, and `mf`.

The module also exports platform helpers including `tt`, `ig`, `pin`, `fb`, `tw`, `vd`, `mf`, `th`, `mg`, `sc`, `sp`, `yt`, and `sf`, plus `api(endpoint)`.

`api(endpoint)` performs a JSON `fetch` with a 30-second timeout. It is not the SSRF-safe `safeFetch` helper. Platform helpers depend on third-party APIs and their response shapes; callers must validate results and handle failures. No availability or download-quality guarantee is implied.

## Identity and subcommand helpers

### `apps/bot/src/lib/owner.ts`

| Export | Purpose |
| --- | --- |
| `ownerEntries(owners)` | Normalizes configured owner entries. |
| `resolveOwners(sock, owners)` | Resolves available LID mappings for configured phone-number owners. |
| `isOwner(sock, jids, owners)` | Checks server-provided sender JIDs and LID/phone mappings. |

Never treat message text, contact names, or quoted content as proof of ownership.

### `apps/bot/src/lib/subcommand.ts`

This module provides `subcommandPlugin`, `createRouter`, `permitted`, target parsing, and group/member helpers. See [PLUGINS.md](PLUGINS.md#subcommand-plugins) for the plugin-facing contract and permission values.

## Store and plugin lifecycle

### `apps/bot/src/lib/core/store/database.ts`

```javascript
import { openStore } from "#core/store/database.js";

const store = openStore(path, { retentionDays: 14, maxMessages: 100_000 });
```

`openStore` uses `node:sqlite` and returns the persistent message/contact/chat store API, including `getMessage`, `find`, `contact`, `nameOf`, `recent`, `remember`, `prune`, and `close`. The authentication database is separate and is managed by Baileys in `apps/bot/src/main.ts`.

### `apps/bot/src/lib/core/plugins.ts`

The loader exports `getAllPlugins`, `loadPlugins`, `reloadSinglePlugin`, `reloadAllPlugins`, and `cleanupPlugins`. These are internal lifecycle functions, not a public plugin registry API. See [PLUGINS.md](PLUGINS.md#lifecycle) for the contract and cleanup expectations.

## Experimental calls

### `apps/bot/src/lib/calls.ts`

The call module exports `getCalls`, `setIncomingPolicy`, `getIncomingPolicy`, `callsLoaded`, session helpers, media playback/recording helpers, and `destroyCalls`.

Call support is experimental and depends on `baileys-voip`. It is disabled at startup by default. Enabling it requires a controlled account and explicit validation; do not present call recording or playback as a stable, universally supported feature.

## Validation

Use the repository's tests and checks for changes to these interfaces:

```bash
bun run check
bun run lint
bun run test
```

For network, media, store, or lifecycle changes, add focused tests and state whether validation was simulated or performed against a live service. Do not infer live WhatsApp compatibility from the automated suite.

<p align="center">
  <a href="#top"><img src="../.github/assets/badge-back-to-top.svg" alt="Back to top"></a>
  <a href="API.md"><img src="../.github/assets/badge-lang-en.svg" alt="English"></a>
  <a href="API.id.md"><img src="../.github/assets/badge-lang-id.svg" alt="Bahasa Indonesia"></a>
</p>

<img src="../.github/assets/readme-footer.svg" alt="Animated Liora footer" width="100%">
