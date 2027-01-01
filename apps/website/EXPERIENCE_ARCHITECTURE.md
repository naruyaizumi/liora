# Liora Pixel World — Experience Architecture

- **Date:** 2027-01-01
- **Branch:** `vibe/pixel-world-1cd7af`
- **Base:** `main` at `368462f`, including the merged editorial website from PR #164
- **Status:** implemented and verified locally with live GitHub build data; see [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md) for evidence. Deployment and live third-party synchronization are not yet verified

## 1. Repository audit

### Current implementation

- `apps/website` is an Astro 7.5.8 application with static output, strict TypeScript, custom CSS, Notion build-time ingestion, dynamic Notion routes, a custom sitemap, and Pagefind 1.6.0.
- The merged site has a light-first editorial identity, self-hosted Anybody/Public Sans/IBM Plex Mono fonts, product/ecosystem/project pages, native interactions, and a small build-time GitHub activity module.
- GitHub activity is limited to repository push and latest-release fields. Failed requests become repository links; there is no runtime synchronization, cache, webhook, activity visualization, or freshness model.
- Search is a dialog around Pagefind's default ranking. It has keyboard support and safe highlighting, but no intent routing, typo-tolerant candidate strategy, recent searches, category filters, or explicit application-level field ranking.
- The website workflow runs check, test, and build on path-scoped pushes and pull requests, manual dispatch, and a nightly schedule. It uploads the static artifact but does not deploy it.
- Cloudflare Pages is the documented target. Its current project root is the repository root and its static output is `apps/website/dist`.

### Constraints and opportunities

- Astro should remain the content and document layer. A client-rendered SPA would make documentation, metadata, and no-JavaScript access worse without improving the requested scenes.
- Real runtime GitHub synchronization cannot be implemented in static HTML alone. Cloudflare Pages Functions fit the documented host; a different host would need an equivalent server runtime.
- The bot and website are independent components. Playground simulations must not imply a WhatsApp connection, and no bot runtime files need to change.
- The existing routes, Notion pipeline, metadata, sitemap, documentation layouts, and Pagefind index are reusable foundations.
- The current visual system is coherent but intentionally editorial. The new request requires a different identity, so the public theme, logo, navigation, and homepage will change while source-aligned content remains available.

## 2. Experience direction

### Concept: Signal Wilds

Liora becomes a small, explorable signal world rather than a conventional project page. A message enters at the edge, travels through plugin structures, and causes observable changes in the repository landscape. The visitor can influence the scene, meet the guide, inspect real repository activity, and experiment with the rendering system.

The central statement remains **“Where Automation Evolves.”** The world is a visualization of real project boundaries, not evidence of unimplemented bot capabilities.

### Art direction

- A 4px interface grid, 16px environment tiles, 16×16 character sprites, integer scaling, and nearest-neighbor sampling.
- A controlled palette of night ink, blue slate, warm paper, signal cyan, mint, and amber. Color ramps use solid bands and deliberate dithering rather than decorative gradients.
- Selective dark outlines, cluster shading, hard offset shadows, square controls, and crisp-edged SVG icons.
- An orthographic isometric 3D hero with low-poly/voxel structures, billboard sprites, fog, bounded particles, dynamic directional lighting, and cursor/scroll camera movement.
- Layered 2D parallax and Canvas 2D sprites outside the hero. Three.js is not used for charts, documentation, or the whole page.
- Pixelify Sans for expressive display type, Silkscreen for small pixel labels, Public Sans for readable body copy, and IBM Plex Mono for technical values. Pixel fonts never set long documentation paragraphs.

### Original identity

- The **Liora Path mark** is an open, stepped L-shaped route with three signal nodes. Its negative space and ascending route represent inspection, extension, and evolution; it is not a sparkle, orb, brain, or generic geometric badge.
- SVG sources include compact marks, presentation logos, light/dark variants, and an animated inline variation. The favicon uses the compact mark on a 4px-aligned field.
- **Lio**, the guide, is an original signal-fox sprite with a stepped tail echoing the Path mark. Lio is a website character, not a claimed bot feature or intelligent chatbot.

## 3. Experience architecture

### Routes

- `/` — animated world hero, message journey, architecture explorer, real activity pulse, contribution portals, and an intentional bottom boundary.
- `/activity` — repository overview, commit/release/pull-request/issue/workflow visualizations, contributor and branch metadata, freshness controls, and API response inspection.
- `/playground` — pixel rendering lab, safe static plugin-contract checks, and a clearly labeled local message-path simulation.
- `/search` — dedicated intelligent search with intent suggestions, filters, history, highlighting, and keyboard navigation.
- Existing product, ecosystem, engineering, project, development, operations, governance, documentation, Notion, and utility routes remain available.

### Shared systems

```text
apps/website/
├── scripts/                 # Build-time search index and asset generation
├── src/
│   ├── components/          # Astro document and interactive surfaces
│   ├── lib/
│   │   ├── github/          # Shared snapshot types, normalization, and client
│   │   ├── graphics/        # Palette, dithering, and rendering helpers
   │   ├── mascot/           # Sprite data and explicit state machine
│   │   ├── search/          # Intent resolution and relevance ranking
│   │   ├── world/           # Lazy Three.js scene lifecycle
│   │   └── motion.ts        # Shared timing and reduced-motion helpers
│   ├── pages/               # Static routes and build-time data endpoint
│   └── styles/              # Tokens, primitives, and responsive compositions
├── tests/
└── public/
    ├── brand/
    ├── sprites/
    └── fonts/
functions/                   # Cloudflare Pages Functions at the Pages project root
├── api/github/activity.ts
├── api/github/webhook.ts
└── _lib/                    # Server-only cache, refresh, and verification code
```

The root `functions/` location is intentional: Cloudflare documents that Functions must be at the Pages project root, not inside `dist`. The current Pages project root is the repository root. The website workflow will include this integration boundary in its path triggers and type checks.

## 4. Rendering and motion decisions

| Area | Decision | Reason |
| --- | --- | --- |
| Document rendering | Astro static output | Preserves crawlable content, metadata, Notion routes, and no-JavaScript access. |
| Hero 3D | Three.js, dynamically imported | The requested orthographic voxel environment needs real depth, lighting, camera movement, and raycast interaction. |
| Mascot and pixel lab | Native Canvas 2D | Integer-scaled sprite atlases and procedural tiles do not need a rendering framework. |
| Diagrams and charts | Native SVG/HTML | Accessible links, labels, and tooltips are sufficient; 3D charts would reduce clarity. |
| Animation | CSS, Web Animations API, rAF, and Three.js timers | Native APIs cover the selected interactions without GSAP or a React renderer. |
| Scrolling | Native scroll with passive progress readers | No scroll hijacking or Lenis dependency. |
| UI framework | None | Astro scripts and native controls are sufficient; React would add hydration without a corresponding benefit. |
| Search | MiniSearch primary interface; Pagefind retained | MiniSearch supplies BM25, prefix and fuzzy candidates, and field boosts required by the new interface. Pagefind remains generated for compatibility and fallback integrations. |
| HTML extraction | Cheerio at build time only | Robustly extracts rendered static and Notion HTML instead of parsing markup with regular expressions. |
| Runtime sync | Pages Functions + optional GitHub token + KV | Matches the documented host and keeps credentials and webhook verification server-side. |

GSAP, Motion, React Three Fiber, PixiJS, Lottie, Rive, D3, ECharts, Lenis, WebGPU, Durable Objects, D1, and an external CMS are not introduced. Their capabilities are not needed for the selected scenes and data model. WebGL through Three.js is used only where the experience genuinely needs it.

## 5. Mascot and discovery system

Lio uses an atlas with explicit idle, walk, run, jump, climb, fall, celebrate, think, speak, sleep, react, and rocket states. A state machine defines allowed transitions; animation frames never fire as unrelated random effects.

Inputs include scroll direction and velocity, section context, pointer proximity, click/keyboard activation, idle time, page visibility, and top/bottom boundaries. Animation state, minimized state, and discovered interactions persist locally. Wide screens reserve a content-free mascot rail; smaller screens begin with a compact restore control unless the visitor explicitly restores the full guide. The character has a visible focus target, an accessible name, a small non-modal hint surface, and a minimize control.

Reduced motion selects static frames and disables travel, parallax, particles, and nonessential transitions. Without JavaScript or WebGL, the page retains static artwork and every content link.

Easter eggs use a small registry with named triggers, controlled rewards, and persisted discovery state. Examples include a keyboard sequence, repeated mark activation, mascot reactions, and a bottom-boundary object. None is required for navigation or documentation.

## 6. GitHub synchronization

### Data

The snapshot normalizes only successfully retrieved GitHub REST data: repository metadata, commits, releases and assets, pull requests, issues, contributors, branches, tags, workflow runs, and optional traffic data when the credential permits it. Commit charts derived from a bounded commit query are labeled with that bound. Missing values remain `null` or empty; they never become invented zeros.

### Runtime flow

1. `GET /api/github/activity.json` returns a fresh cached snapshot when available.
2. A stale or missing cache triggers a bounded server-side GitHub refresh with timeouts, limited concurrency, retry/backoff for transient responses, and rate-limit metadata.
3. Successful refreshes update KV. Failed refreshes return stale cached data with an explicit stale indicator when possible.
4. If no server snapshot is available, the client uses the build-time `/data/github-activity.json` snapshot and labels its actual source and timestamp.
5. `POST /api/github/webhook` requires `GITHUB_WEBHOOK_SECRET`, verifies `X-Hub-Signature-256` against the raw body with Web Crypto, validates the event and repository, limits body size, and records the delivery ID in KV for replay suppression.
6. Accepted events refresh the relevant snapshot through `waitUntil`. The response says `accepted`, not that synchronization has already completed.
7. The dashboard supports manual refresh and visibility-aware periodic refresh. It displays source, synchronization mode, last successful synchronization, stale/error state, and links to the underlying GitHub resources.

The existing nightly build remains a scheduled fallback. The UI must not call polling or scheduled builds instantaneous or real-time. Webhook delivery, KV behavior, token permissions, and traffic access require deployed verification.

### Server-only configuration

- `GITHUB_TOKEN` — optional read-only token for higher limits and permitted traffic endpoints; never sent to browser code.
- `GITHUB_WEBHOOK_SECRET` — required only for webhook verification.
- `GITHUB_CACHE` — KV binding for shared snapshots, stale fallback, and webhook delivery records. Webhook mode requires it.

## 7. Intelligent search

A post-build script extracts rendered page and heading-section documents into a versioned static JSON index. It records title, description, headings, keywords, category, content, and URL. No credentials or private Notion metadata are included beyond the already public page body.

The browser creates a MiniSearch index with field boosts for title, headings, keywords, description, and body. Application-level reranking adds exact title and phrase priority, token-boundary checks, prefix behavior, match coverage, and a fuzzy-match penalty. Conservative token normalization avoids aggressive stemming of technical terms.

Curated intent rules map questions about installation, environment configuration, plugin creation, events, releases, and database configuration to existing destinations. They assist ranking; they do not invent answers. The interface includes suggestions, category filters, local recent searches with a clear control, safe highlighting, empty/no-result guidance, URL state, and keyboard navigation.

Pagefind metadata, filters, weighting, and indexing remain in the build. The new search interface uses MiniSearch because Pagefind 1.6 does not provide the required application-level intent and typo-tolerant candidate strategy on its own.

## 8. Playground boundaries

- The pixel lab executes only local rendering code chosen by the website. Palette, pixel size, dithering, sprite state, and playback controls alter real Canvas output; PNG export is user-initiated.
- The plugin contract editor performs static checks only. It never evaluates or transpiles submitted code.
- The message-path demonstration uses the documented `example-ping` contract and default prefixes. It is explicitly labeled as a local simulation and never connects to WhatsApp.
- The activity API inspector displays only public snapshot metadata and links; it cannot reveal server environment variables.

## 9. Quality and delivery evidence

The identity, rendering, mascot, GitHub, search, and playground phases are implemented. Final type checks, 100 unit tests, 15 browser tests, production builds, Pagefind/MiniSearch generation, build-link validation, axe scans, live GitHub comparison, screenshot review, and eight Lighthouse runs are recorded in [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md).

Remaining work is deliberately external to the local implementation: maintainer-controlled Pages/KV/webhook verification, production Notion and canonical validation, broader browser/device/assistive-technology testing, and field performance review. Delivery is a dedicated branch and draft pull request only; do not merge or deploy from this document.
