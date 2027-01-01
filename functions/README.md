# Liora Website Functions

Cloudflare Pages Functions for the public Liora website. This directory is intentionally at the **repository root** because the documented Pages project root is the repository root and the static output is `apps/website/dist`.

## Endpoints

- `GET /api/github/activity.json` — returns a normalized public GitHub snapshot. Fresh KV data is used when available; stale or missing data triggers a bounded refresh. If refresh fails, the function returns stale data when possible or fetches the static `/data/github-activity.json` asset through `env.ASSETS`.
- `GET /api/github/activity.json?refresh=1` — requests a server-side refresh, subject to the same timeout, retry, cache, and fallback rules.
- `POST /api/github/webhook` — verifies a GitHub webhook before parsing JSON and schedules a refresh through `waitUntil`.

The function source is in `api/github/`; shared server helpers are in `_lib/`. Website snapshot types, normalization, and GitHub client code are shared with `apps/website/src/lib/github/` without importing browser dashboard modules into the Workers TypeScript project.

## Server-only configuration

Configure these in the Cloudflare Pages project, not in client-side code or the bot's root `.env`:

| Name | Required | Purpose |
| --- | --- | --- |
| `GITHUB_TOKEN` | No | Read-only GitHub credential for higher API limits and endpoints permitted by that credential. Traffic data is displayed only when returned. |
| `GITHUB_WEBHOOK_SECRET` | For webhooks | Secret used to verify `X-Hub-Signature-256`. Use a unique random value of at least 16 characters. |
| `GITHUB_CACHE` | For shared cache and webhooks | Cloudflare KV namespace binding used for snapshots and replay-suppression records. This is a binding name, not a secret value. |

`NOTION_API_KEY`, `NOTION_ROOT_PAGE_ID`, and `PUBLIC_SITE_URL` remain build-time website settings documented in `apps/website/README.md`.

## Webhook contract

1. Configure the webhook for `naruyaizumi/liora` with the same secret stored in Pages.
2. Send `application/json` with `X-Hub-Signature-256` and a unique `X-GitHub-Delivery` value.
3. Supported events are `push`, `pull_request`, `issues`, `release`, `create`, `delete`, `workflow_run`, `milestone`, `label`, and `repository`.
4. The function limits the raw body to 1,000,000 bytes, verifies HMAC-SHA256 before JSON parsing, validates the repository, and suppresses replayed delivery IDs for seven days.
5. An accepted response has HTTP 202 and `synchronized: false`; refresh completion happens asynchronously. It is not an instantaneous-update claim.

## Verification boundary

- `bun run --filter @liora/website check` includes `functions/tsconfig.json`.
- `apps/website/tests/webhook.test.ts` uses dependency-injected mocks for signatures, replay suppression, cache hits, stale fallback, static assets, and unsupported methods.
- `astro preview` serves static output only. It does **not** emulate Pages Functions, KV, `waitUntil`, or deployed bindings.
- No deployed webhook, KV namespace, token permission, traffic endpoint, or production URL has been verified by this change. Test those explicitly in a maintainer-controlled preview before claiming live synchronization.

Never commit real tokens or webhook secrets, log credentials, or expose them through `PUBLIC_` variables.
