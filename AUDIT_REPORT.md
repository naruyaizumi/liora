# Repository Audit Report

## Scope

Audit scope covered the JavaScript application, shell installer and service scripts, package manifest, environment template, and GitHub Actions workflow in this repository. Validation performed:

- JavaScript syntax check for every `src/**/*.js` file
- Security-focused repository review
- Static review of lifecycle, cache, HTTP, shell, plugin, and configuration code
- Search for silent catches, timers, process execution, dynamic evaluation, file operations, and repeated API patterns

No application code was modified.

## Executive Summary

The repository has several important reliability and security hardening gaps, but no repository-wide secret or direct dependency issue was confirmed by the available review. The highest-risk items are predictable pairing-code generation, unescaped JSON logger output, unbounded external API calls, and shutdown/resource lifecycle gaps.

| Severity | Count |
|---|---:|
| Critical | 0 |
| High | 2 |
| Medium | 7 |
| Low | 2 |

## Findings

### 1. Pairing codes are generated with non-cryptographic randomness

- **Severity:** High
- **Confidence:** 9/10
- **File:** `src/config.js`
- **Lines:** 43-49, 407-420
- **Category:** Security

`generatePairingCode()` uses `Math.random()`, which is predictable and is unsuitable for authentication secrets. The same function is used for the bot's pairing code fallback. The environment template also supplies a fixed example code at `PAIRING_CODE=CUMICUMI` (`.env.example:23`), so installations that copy the template unchanged may use the same public value.

**Remediation:** Generate the code with `crypto.randomInt(36)` or `randomBytes()` and rejection sampling, and remove or clearly warn against fixed pairing-code examples. Prefer requiring explicit configuration rather than silently generating or using a default known code. Rotate an existing code after this change.

### 2. JSON logger construction does not escape or serialize values

- **Severity:** High
- **Confidence:** 8/10
- **File:** `src/config.js`
- **Lines:** 249-274
- **Category:** Security / Reliability

The non-pretty log formatter manually interpolates message strings and object values. Quotes, backslashes, control characters, and unprintable values in `message` or `value` can produce invalid JSON or inject additional fields/log lines. Object values that are `undefined`, `null`, `NaN`, circular, or strings are not safely represented.

**Remediation:** Replace manual field assembly with `JSON.stringify({ level, time, msg, pid, ...extraFields })`. Normalize `Error` objects and arbitrary values before serialization, and use a depth/size limit for structured fields.

### 3. Downloader API calls omit HTTP status and timeout handling

- **Severity:** Medium
- **Confidence:** 9/10
- **File:** `src/lib/downloader.js`
- **Lines:** 80-236
- **Category:** Error handling / Availability

Every provider helper calls `fetch()` and immediately calls `res.json()` without checking `res.ok`, setting an abort timeout, or bounding response size. Gateway HTML, 401/403/429 responses, proxy failures, or stalled connections can produce misleading JSON errors or leave plugin work pending indefinitely.

**Remediation:** Add a shared `fetchJson` helper that uses `AbortSignal.timeout(...)`, checks `res.ok`, limits or streams the response body, validates the response shape, and maps provider failures to stable errors.

### 4. YouTube plugin API calls also lack timeout and HTTP status checks

- **Severity:** Medium
- **Confidence:** 9/10
- **File:** `src/plugins/downloader/downloader-ytplay.js`
- **Lines:** 71-150
- **Category:** Error handling / Availability

The MP4, search, MP3, and query branches call third-party APIs without `AbortSignal.timeout()` or `res.ok` checks. Search and media operations can therefore hang or interpret an error page as JSON and produce inconsistent user errors.

**Remediation:** Reuse a timeout-aware JSON fetch helper, check status before parsing, validate `data.result`, and cap result counts and strings before constructing interactive messages.

### 5. Auth database shutdown may not complete before process exit

- **Severity:** Medium
- **Confidence:** 8/10
- **File:** `src/main.js`
- **Lines:** 232-240
- **Category:** Lifecycle / Data integrity

`auth.close()` is called without awaiting it or recording a returned promise/rejection. In Node, if the close operation is asynchronous, `shutdown()` may finish and `process.exit()` run before SQLite/session state is fully closed.

**Remediation:** `await auth.close()` when it returns a promise, and retain a caught error/rejection path. Consider a bounded close timeout and only exit after shutdown is settled.

### 6. Disconnect timeout timer is not cleared

- **Severity:** Medium
- **Confidence:** 8/10
- **File:** `src/main.js`
- **Lines:** 217-224
- **Category:** Memory / Lifecycle

The `Promise.race()` timeout is created but never cleared when `global.sock.disconnect()` resolves first. The timer remains allocated for up to five seconds and can keep a shutdown process alive or retain the timeout closure.

**Remediation:** Implement a helper that uses `clearTimeout()` in `finally`, or avoid a timer and use a cancelable timeout primitive.

### 7. Handler reload is tied to the process working directory and suppresses reload failures

- **Severity:** Medium
- **Confidence:** 8/10
- **File:** `src/lib/core/connection.js`
- **Lines:** 149-169
- **Category:** Bug / Error handling

The handler path is reconstructed from `process.cwd()` rather than `import.meta.dirname` or the repository root. Running the bot with a different working directory causes dynamic reloads to import or fail against the wrong path. The surrounding import `catch` is silent, so operators receive no diagnostic and the reload may continue with stale or partially registered state.

**Remediation:** Resolve the handler path relative to `src/main.js` or derive it from `pluginFolder`/a stable configuration. Log the import error and return failure; only unregister/register handlers after a successful module load.

### 8. Single-plugin reload can leave a cleaned plugin registered after reload failure

- **Severity:** Medium
- **Confidence:** 8/10
- **File:** `src/lib/core/connection.js`
- **Lines:** 247-271
- **Category:** Reliability

`reloadSinglePlugin()` calls the old plugin's `cleanup()` before attempting to import and initialize the replacement. If import or `init()` fails, it returns `false` but leaves `global.plugins[filename]` pointing to the old cleaned instance.

**Remediation:** Load/import and initialize the replacement first; only then run old cleanup and swap the plugin map entry. If initialization fails, remove or preserve the last-known-good plugin explicitly and report the failure.

### 9. Plugin loading can start partially initialized state when `init()` fails

- **Severity:** Medium
- **Confidence:** 7/10
- **File:** `src/lib/core/connection.js`
- **Lines:** 31-78
- **Category:** Reliability / Error handling

The loader initializes modules before assigning them to `global.plugins`, but it catches failures and deletes the entry. Cleanup code or initialized resources inside a module may have succeeded before a later step failed, yet no cleanup is invoked for that failed module.

**Remediation:** Define and enforce an initialization transaction: module `init()` must clean up its own partially acquired resources on failure, or the loader must retain module metadata and call a compensating cleanup once available.

### 10. Uploaded payload size is not bounded in the uploader module

- **Severity:** Medium
- **Confidence:** 7/10
- **File:** `src/lib/uploader.js`
- **Lines:** 240-258
- **Category:** Memory / Availability

The uploader converts or receives a buffer and sends the complete body to a provider. The module also reads the whole provider response with `res.text()`. It has no explicit maximum upload or response size, apart from the input arriving from WhatsApp/Baileys. A malformed or large provider response can increase memory use.

**Remediation:** Enforce the maximum accepted upload size before provider calls, stream or cap response bodies, and reject content-length values above a provider-specific bound.

### 11. Store cache background refresh can queue and repeatedly reschedule stale refreshes

- **Severity:** Low
- **Confidence:** 6/10
- **File:** `src/lib/core/store/store.js`
- **Lines:** 78-92
- **Category:** Race / Cache correctness

`refreshGroup()` schedules `refreshGroup(id)` after an inflight fetch and tracks only a single `queued` entry. If multiple group participant update events arrive while inflight, a refresh is queued once; if events continue after the queued refresh starts, it can start again or leave update timing uncertain.

**Remediation:** Implement a generation counter or coalesce refreshes into a single explicit debounce. Avoid promises that recurse indefinitely and add an error/timeout path to every fetch.

### 12. Owner file-manager operations rely on unrestricted resolved paths

- **Severity:** Low
- **Confidence:** 7/10
- **File:** `src/plugins/owner/owner-file.js`
- **Lines:** 97-109, 122-144
- **Category:** Security / Safety

The save, delete, and get actions resolve and operate on user-provided paths. This plugin is owner-only, but an owner account or compromised owner session can delete or overwrite files outside the intended source tree (including session/auth data). The code has no repository-root containment or allowlist.

**Remediation:** Restrict paths to a configured repository/workspace root and reject `..`, absolute paths, symlinks, and sensitive paths such as `.env`, `database/`, and shell state. Add a dry-run/confirmation pattern for delete operations.

## Duplicate Code and Maintainability

### Repeated provider fetch/JSON/error handling

There are repeated `fetch(...)`, `await res.json()`, and response-shape checks across `src/lib/downloader.js:80-236` and `src/plugins/downloader/downloader-ytplay.js:71-150`. Similar provider-specific API wrappers in `src/lib/uploader.js:240-260` also implement separate request/error handling.

**Remediation:** Extract:

- a shared `fetchJson(url, options)` helper with timeout, status, size, and JSON validation
- a shared provider response validator
- a shared error formatter

This would reduce inconsistent behavior and make timeout/SSRf/privacy protections easier to enforce consistently.

### Repeated plugin error handling

Several plugins implement nearly identical loading, loading-reaction, try/catch, and error-reply sequences, including `src/plugins/downloader/downloader-download.js:404-406`, `src/plugins/downloader/downloader-ytplay.js:160-163`, `src/plugins/tool/tool-tourl.js:82-86`, and `src/plugins/tool/tool-tool.js:169-172`.

**Remediation:** Use a shared plugin wrapper/helper for loading state and standard error reporting. Do not silently swallow exceptions where operators need diagnostics.

### Repeated media download and conversion logic

Media retrieval and format conversion repeat across `src/plugins/maker/maker-sticker.js`, `src/plugins/tool/tool-tool.js`, `src/plugins/owner/owner-story.js`, and `src/lib/converter.js`.

**Remediation:** Consolidate source selection, file-type validation, size limits, and temporary-file cleanup behind one media utility. This is a maintainability improvement, not a confirmed functional defect.

## Positive Controls Observed

- `src/lib/fetch.js:43-92` uses DNS/IP blocklisting and re-checks redirects for private-network targets.
- `src/lib/fetch.js:99-168` provides redirect limits, timeouts, response-size limits, and URL credential/scheme checks.
- `src/lib/converter.js:24-101` uses a temporary directory and `finally` cleanup for FFmpeg inputs/outputs.
- `src/lib/core/store/store.js:20-36` limits name and group caches by size.
- The GitHub Actions workflow includes ESLint, dependency audit, Trivy, and CodeQL jobs.

## Security Summary

No directly exploitable vulnerability was confirmed in the repository's security-focused review beyond the pairing-code, JSON logging, and owner-path safeguards documented above. The eval and shell plugins are intentionally powerful owner-only features; they should be treated as administrative interfaces and protected accordingly.
