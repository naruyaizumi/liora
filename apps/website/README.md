# Liora Website

The public website and knowledge hub for the Liora ecosystem, built with Astro and statically generated. Notion serves as the optional content source for public documentation and is ingested at build time.

This is one component within the Liora monorepo. For ecosystem identity and shared engineering principles, see the [root README](../../README.md) and [PROJECT.md](../../PROJECT.md).

## Purpose and current technology

The website explains Liora's identity, engineering philosophy, components, architecture, maturity, and contribution paths. It also provides source-aligned technical documentation, ranked search, real GitHub activity, an animated pixel world, an interactive guide, and bounded developer playgrounds.

| Area | Current choice |
| --- | --- |
| Framework | Astro `^7.5.8` with static output |
| Language | Strict TypeScript |
| Styling | Custom CSS tokens, scoped component styles, and responsive native CSS |
| Content | Existing static content plus optional Notion API ingestion at build time |
| Search | Generated MiniSearch index for ranked search; Pagefind retained and generated for compatibility |
| GitHub data | REST snapshots at build time, with optional Cloudflare Pages Functions and KV refresh |
| Graphics | Lazy Three.js hero, native Canvas 2D, SVG diagrams, and sprite atlases |
| Deployment | Static output in `apps/website/dist`; root `functions/` for the documented Cloudflare Pages project |
| Package | `@liora/website` in the Bun workspaces |

These choices are specific to the website component. They are not mandatory for other Liora components.

## Current identity and public pages

[EXPERIENCE_ARCHITECTURE.md](EXPERIENCE_ARCHITECTURE.md) is the current architecture and art-direction record. [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md) contains measured outcomes and unverified items. [DESIGN_DIRECTION.md](DESIGN_DIRECTION.md) is explicitly retained as superseded editorial history.

The current **Signal Wilds** identity uses a dark-first pixel world with a light override, a 4px interface grid, integer-scaled sprites, hard offset shadows, and the original Liora Path mark. Pixelify Sans is used for display type, Silkscreen for small labels, Public Sans for readable body copy, and IBM Plex Mono for technical values. Fonts are self-hosted with license notices.

Primary destinations:

- `/` — animated world, architecture explorer, project pulse, and contribution paths.
- `/product` — verified capabilities and explicit maturity boundaries.
- `/activity` — normalized GitHub activity with source and freshness metadata.
- `/playground` — Canvas rendering, static plugin checks, and a local message-path model.
- `/search` — intent-aware ranked search with filters, suggestions, history, and keyboard navigation.
- `/docs` and `/docs/*` — source-aligned bot guides and optional Notion routes.
- `/ecosystem`, `/engineering`, `/project` — ecosystem, engineering, and project context.
- `/development`, `/operations`, `/governance` — existing contribution and operational guides.

Feature labels distinguish Available, In Development, Experimental, and Planned. Available means implemented, not production-guaranteed.

## Project structure

```text
apps/website/
├── EXPERIENCE_ARCHITECTURE.md
├── IMPLEMENTATION_REPORT.md
├── public/
│   ├── brand/       # Original SVG identity variants
│   ├── fonts/       # Self-hosted WOFF2 fonts and licenses
│   ├── sprites/     # Mascot atlas and static fallback
│   ├── favicon.svg
│   └── og-image.*   # Social card source and rendered PNG
├── scripts/         # Build-time search index and sprite generation
├── src/
│   ├── components/  # Document, navigation, graphics, and interactive surfaces
│   ├── layouts/     # Base, site, and documentation layouts
│   ├── pages/       # Static routes and build-time data endpoints
│   ├── styles/      # Global tokens, pixel world, and playground styles
│   └── lib/         # GitHub, graphics, mascot, search, world, and Notion modules
├── tests/
│   ├── *.test.ts    # bun:test unit and integration tests
│   └── browser/     # Playwright interaction, responsive, and axe specs
├── playwright.config.ts
├── astro.config.mjs
├── package.json
└── tsconfig.json
functions/             # Cloudflare Pages Functions at the Pages project root
├── api/github/
├── _lib/
└── README.md
```

The root `functions/` location is intentional. Do not move it into `apps/website/functions` or `dist` without re-evaluating the Pages project root.

## Local development

Run from the repository root with Bun 1.5.0:

```bash
bun install --frozen-lockfile

# Optional: configure Notion and public canonical URL
cp apps/website/.env.example apps/website/.env

# Start the development server
bun run --filter @liora/website dev

# Strict website and Functions checks
bun run --filter @liora/website check

# Unit and mocked integration tests
bun run --filter @liora/website test

# Production build, both search indexes, and build validation
bun run --filter @liora/website build

# Re-run local link, anchor, metadata, and sitemap validation
bun run --filter @liora/website validate:build

# Browser tests against a loopback-only production preview
bun x playwright install chromium
bun run --filter @liora/website test:browser
```

The Playwright configuration binds only to `127.0.0.1:4321`. `astro preview` serves static output; it does not emulate Pages Functions, KV, webhook delivery, or `waitUntil`.

You do not need to install, configure, or test the WhatsApp bot for routine website work.

## Environment and bindings

| Name | Required | Description |
| --- | --- | --- |
| `NOTION_API_KEY` | For Notion sync | Notion integration token. Build-time only. |
| `NOTION_ROOT_PAGE_ID` | For Notion sync | Root Notion page to ingest. |
| `PUBLIC_SITE_URL` | No | Canonical origin for metadata and sitemap. Confirm the maintainer's production value. |
| `GITHUB_TOKEN` | No | Read-only token for build-time and Pages Functions GitHub requests. Never expose it in browser code. |
| `GITHUB_WEBHOOK_SECRET` | For webhooks | Server-only webhook secret, at least 16 characters. |
| `GITHUB_CACHE` | For shared cache/webhooks | Cloudflare KV binding name, configured in Pages rather than as a public environment value. |

Copy `apps/website/.env.example` to `apps/website/.env` for local build settings. Never commit `.env` or real credentials. See [functions/README.md](../../functions/README.md) for the server-only deployment contract.

## Search architecture

`bun run --filter @liora/website build` performs these steps:

1. Astro renders static and available Notion pages.
2. `scripts/generate-search-index.ts` extracts page and anchored-section documents into `dist/search/index.json`.
3. Pagefind writes its compatible index to `dist/pagefind`.
4. `scripts/validate-build.ts` checks local references, anchors, metadata, and sitemap targets.

The dedicated `/search` interface loads the MiniSearch document index locally. It supports exact title/phrase prioritization, field weights, token boundaries, prefix matching, bounded typo tolerance, curated intent routing, category filters, suggestions, safe highlighting, local recent searches, URL state, and keyboard navigation. Intent rules assist navigation; they are not a claim of semantic AI understanding.

Pagefind remains generated with category/description metadata. The 404, API/data output, and dedicated search application are excluded from the MiniSearch document index. To regenerate both indexes from an existing Astro build:

```bash
bun run --filter @liora/website search:index
```

## GitHub activity and synchronization

GitHub remains authoritative. Snapshots include only successfully retrieved repository metadata, commits, releases, pull requests, issues, contributors, branches, tags, workflow runs, and permission-limited traffic. Missing values remain unavailable rather than invented zeroes. Bounded commit-derived charts are labeled with their limits.

- Builds fetch a static snapshot with timeouts and an explicit unavailable fallback.
- Optional Pages Functions provide fresh KV hits, bounded refresh, stale fallback, and static-asset fallback.
- Signed webhooks verify the raw body before JSON parsing, validate the repository, suppress replayed deliveries, and schedule refresh through `waitUntil`.
- The dashboard displays source, retrieval timestamps, freshness, errors, rate-limit metadata, and links to GitHub.

Scheduled builds and on-request refresh are not instantaneous synchronization. Deployed KV, token permissions, webhook delivery, and traffic access remain unverified until tested in a maintainer-controlled Pages preview.

## Playground safety

- The Canvas lab runs only website-selected rendering code. Controls alter real palette, dithering, integer scale, sprite frames, and playback; PNG export is local and user-initiated.
- The plugin editor performs bounded static pattern checks only. It never evaluates, imports, or transpiles submitted source and is not a security audit.
- The message simulator uses only the fixed documented `example-ping` contract. It has no socket, WhatsApp session, authentication database, network request, or submitted-code execution.

Real Liora plugins are not sandboxed. Owner, shell, file, network, and call features require trusted operation and source review.

## Notion integration

Notion ingestion runs **at build time only**. Credentials are never exposed to browser-side JavaScript, and generated static pages make no Notion API requests.

### Setup

1. Create a Notion integration and share a root page with it.
2. Set `NOTION_API_KEY` and `NOTION_ROOT_PAGE_ID`.
3. Run the website build. Child pages are discovered recursively up to the existing depth limit.
4. Archived and trashed pages are excluded.

The existing pipeline supports paragraphs, headings, lists, to-do items, toggles, quotes, callouts, dividers, code, tables, images, videos, bookmarks, child pages, and rich text. Unsupported blocks are skipped gracefully. Rendered content is escaped and sanitized; arbitrary Notion HTML and embedded scripts are not rendered.

Notion-hosted media is downloaded when possible because file URLs expire. Failed downloads are skipped with a warning; external media URLs are preserved. Signed Notion URLs are not used as permanent public asset references.

Notion edits do not automatically deploy the website. A maintainer must trigger a rebuild and the configured publishing process.

## Cloudflare Pages configuration

These are maintainer configuration references, not a claim that deployment was performed.

| Setting | Value |
| --- | --- |
| Framework preset | Astro |
| Build command | `bun run --filter @liora/website build` |
| Build output directory | `apps/website/dist` |
| Root directory | Repository root (leave empty) |
| Functions directory | `functions` at the repository root |
| Production branch | `main` |

Configure Notion and canonical URL build variables, plus the optional server-only GitHub token, webhook secret, and KV binding described above. Confirm `PUBLIC_SITE_URL` before deployment; the existing local default and workflow value are intentionally reported as a maintainer decision rather than silently changed here.

## GitHub Actions

`.github/workflows/website.yml` triggers for changes to `apps/website/**`, `functions/**`, the root package manifest, lockfile, and the workflow itself. It also supports manual dispatch and scheduled rebuilds.

The workflow runs strict checks, unit/mocked tests, and the production build with `contents: read`. The build receives the read-only GitHub token for API reliability. It uploads the static artifact for non-PR events and does not deploy the website or interfere with bot CI.

## Testing and quality evidence

```bash
bun run --filter @liora/website check
bun run --filter @liora/website test
bun run --filter @liora/website build
bun run --filter @liora/website test:browser
```

Unit tests cover normalization, webhook verification and cache behavior, search relevance, static plugin checks, local simulation, graphics, mascot transitions, atlas validation, discoveries, navigation, metadata, and Notion rendering. Browser specs cover public routes, local runtime/request errors, 320/768/1440px overflow, keyboard search, Canvas export, static checks, simulation, persistence, WebGL and static fallbacks, reduced motion, mascot clearance, and axe WCAG A/AA scans.

See [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md) for actual counts, measurements, screenshots, known limitations, and unverified deployment items. Automated axe scans are not a WCAG certification.

## Security

- Notion and GitHub credentials remain server-side.
- Webhook HMAC verification occurs before JSON parsing; body size and replay windows are bounded.
- Rendered Notion content and search highlighting use safe text handling and URL validation.
- Playground submissions are never executed.
- Remote contributor avatars are replaced with locally derived initials to avoid third-party image requests.
- `.env` files and real credentials must never be committed or logged.

## Troubleshooting

### Build fails because Notion credentials are required

Set both Notion variables or run without Notion sync to generate only the static routes. Verify that the integration can access the root page.

### No Notion pages are generated

Check the root page ID, integration sharing, build warnings, and whether the page is archived or trashed.

### Search index is unavailable

Run the production build or `search:index`, then confirm `/search/index.json` exists. The interface provides a retry state and direct documentation links.

### GitHub values are unavailable

Inspect the snapshot's source notices and rate-limit metadata. Public API limits, network access, endpoint permissions, and credential scope can all affect retrieval. Missing values are intentionally not replaced with fabricated statistics.

### Functions work locally but not in a preview

`astro preview` does not emulate Pages Functions. Verify the root `functions/` directory, KV binding, server-only variables, webhook secret, and deployed route in the Pages preview.

## Contributing

Start with this README, [EXPERIENCE_ARCHITECTURE.md](EXPERIENCE_ARCHITECTURE.md), and [.github/CONTRIBUTING.md](../../.github/CONTRIBUTING.md). Keep changes scoped to the website and its explicit Functions boundary. Run the checks relevant to your change and do not claim bot, deployed infrastructure, or unrelated component validation.

## License

Apache-2.0 — see the repository root [LICENSE](../../LICENSE).
