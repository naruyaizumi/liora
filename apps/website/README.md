# Liora Website

The public website and knowledge hub for the Liora ecosystem, built with Astro and statically generated. Notion serves as the content management system for public documentation and is ingested at build time.

This is one component within the Liora monorepo. For ecosystem identity and shared engineering principles, see [the root README](../../README.md) and [PROJECT.md](../../PROJECT.md).

## Purpose and current technology

The website explains Liora's identity, engineering philosophy, components, architecture, maturity, and contribution paths. It also provides source-aligned technical documentation and links to repository guides.

| Area | Current choice |
| --- | --- |
| Framework | Astro `^7.5.8` with static output |
| Language | TypeScript |
| Styling | Custom CSS with design tokens |
| Content | Notion API at build time only |
| Search | Pagefind static index |
| Deployment | Static output; Cloudflare Pages settings are documented for maintainer configuration |
| Package | `@liora/website` in the current Bun workspaces |

These choices are specific to the website component. They are not mandatory for other Liora components.

## Project structure

```text
apps/website/
├── DESIGN_DIRECTION.md # Audit, research, and visual decisions
├── public/
│   ├── fonts/         # Self-hosted WOFF2 fonts and OFL licenses
│   ├── favicon.svg
│   └── og-image.png   # Social sharing card (SVG source alongside it)
├── src/
│   ├── components/    # Navigation, content, status, and interactive components
│   ├── layouts/       # Base, site, and documentation layouts
│   ├── pages/         # Product, ecosystem, project, docs, and utility routes
│   ├── styles/        # Global tokens and primitives
│   ├── lib/
│   │   ├── github/    # Cached build-time project activity
│   │   └── notion/    # Notion API client, ingestion, block rendering
│   └── integrations/  # Astro integrations (sitemap)
├── tests/             # bun:test tests
├── astro.config.mjs
├── package.json
├── tsconfig.json
└── .env.example
```

## Design system and public pages

[DESIGN_DIRECTION.md](DESIGN_DIRECTION.md) records the repository audit, reference research, and implementation decisions. The site uses a light-first editorial identity with an explicit dark theme, self-hosted Anybody, Public Sans, and IBM Plex Mono fonts, and native CSS/Astro interactions. No UI or animation framework is required.

Primary public destinations are `/product`, `/ecosystem`, `/docs`, `/engineering`, and `/project`. Existing `/development`, `/operations`, and `/governance` routes remain available. Feature labels distinguish Available, In Development, Experimental, and Planned; Available means implemented, not production-guaranteed.

The homepage flow explorer supports arrow keys and retains all static explanations without JavaScript. Search and theme controls are progressive enhancements. Project activity is fetched from the public GitHub API at build time, cached per build, validated, and replaced with repository links when the API is unavailable. No credential is sent to browser code.

## Local development

Run from the repository root:

```bash
bun install --frozen-lockfile

# Copy environment variables
cp apps/website/.env.example apps/website/.env
# Edit apps/website/.env with your Notion credentials if required

# Start dev server
bun run --filter @liora/website dev

# Build for production
bun run --filter @liora/website build

# Preview production build
bun run --filter @liora/website preview
```

You do not need to install, configure, or test the WhatsApp bot to work on the website unless a genuine dependency requires it.

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `NOTION_API_KEY` | For Notion sync | Notion integration token. Never exposed to browser. |
| `NOTION_ROOT_PAGE_ID` | For Notion sync | Root Notion page ID to ingest. |
| `PUBLIC_SITE_URL` | No | Canonical site URL for SEO. Defaults to `https://liora-4vv.pages.dev`. |

Copy `apps/website/.env.example` to `apps/website/.env` and fill in values. Never commit `.env`.

## Documentation routes

The static manual includes `/docs`, `/docs/installation`, `/docs/plugins`, `/docs/api`, and `/docs/troubleshooting`, alongside the product, ecosystem, engineering, project, development, operations, and governance sections. The `/docs/*` technical guides are bot-component guides; use `/development` for website and general contributor setup. Notion pages are generated at their ingested paths when credentials are configured. Archived and trashed Notion pages are excluded.

## Search

`bun run --filter @liora/website build` runs Astro and then Pagefind. The build indexes elements marked with `data-pagefind-body`; the 404 page and navigation chrome are excluded. The search dialog lazy-loads `/pagefind/pagefind.js`, supports `/`, `Ctrl/Cmd+K`, and Escape, and provides keyboard-navigable results with safe text highlighting. A documentation link remains available without JavaScript. To reindex an existing build without rebuilding Astro, run `bun run --filter @liora/website search:index`.

## Notion integration

The Notion integration runs **at build time only**. Notion credentials are never exposed to browser-side JavaScript, and the generated static site makes no Notion API requests.

### Setup

1. Create a Notion integration at https://www.notion.so/my-integrations
2. Share a Notion page with your integration (this is the root page)
3. Copy the integration token and root page ID to `apps/website/.env`
4. Run `bun run --filter @liora/website build` to ingest content

### How it works

1. The build reads the configured root page from Notion
2. Child pages are discovered recursively (up to a max depth of 10)
3. Blocks are fetched with pagination (100 per request)
4. Supported block types are rendered to safe HTML
5. Notion-hosted media is downloaded and cached during the build
6. Static routes are generated from the page hierarchy

### Supported block types

Paragraphs, headings (h1-h3), bulleted/numbered lists, to-do lists, toggles, quotes, callouts,
dividers, code blocks, tables, images, videos, bookmarks, child pages, and rich text formatting.

Unsupported blocks are skipped gracefully. Arbitrary Notion HTML and embedded scripts are never
rendered — all content is escaped and sanitized.

### Media handling

Notion-hosted file URLs expire. During static generation, supported media is downloaded and
stored in the build output. External media URLs are preserved. Signed Notion URLs are never
used as permanent public asset references.

## Content publishing workflow

1. Edit content in Notion (the root page shared with the integration)
2. Trigger a rebuild:
   - **Manual:** Push a commit or dispatch the website GitHub Actions workflow
   - **Scheduled:** Nightly rebuild via GitHub Actions (when configured)
   - **Deploy hook:** Cloudflare Pages deploy hook (when configured by maintainer)
3. The build fetches the latest Notion content and regenerates static pages
4. A deployment provider publishes the new build when configured

> **Note:** Notion page edits do NOT automatically trigger a deployment. A rebuild must be
> triggered explicitly.

## Cloudflare Pages configuration

The following settings are a maintainer configuration reference. They do not assert that a deployment has been performed or verified.

### Build settings

| Setting | Value |
|---------|-------|
| Framework preset | Astro |
| Build command | `bun run --filter @liora/website build` |
| Build output directory | `apps/website/dist` |
| Root directory | (leave empty — repository root) |
| Production branch | `main` |

### Environment variables (Cloudflare dashboard)

| Variable | Value |
|----------|-------|
| `NOTION_API_KEY` | Your Notion integration token |
| `NOTION_ROOT_PAGE_ID` | Your root Notion page ID |
| `PUBLIC_SITE_URL` | `https://your-project.pages.dev` |

### Deploy hook (optional)

To trigger rebuilds when Notion content changes, configure a Cloudflare Pages deploy hook:

1. In Cloudflare Pages, go to **Settings > Builds** → **Deploy hooks**
2. Create a deploy hook for the `main` branch
3. The hook URL looks like: `https://cloudflare.com/api/pages/deploy-hook/...`
4. Store this URL as a secret — never commit it to the repository
5. Configure your Notion automation or CI to call the hook after content changes

### Custom domain

Until the maintainer configures a custom domain, the site may be served at the Cloudflare Pages
URL (for example, `https://liora.pages.dev`). Update `PUBLIC_SITE_URL` and `robots.txt` accordingly.

## GitHub Actions

The website has an isolated workflow at `.github/workflows/website.yml`:

- Triggers on changes to `apps/website/**`, `package.json`, `bun.lock`, and `.github/workflows/website.yml`
- Also supports manual dispatch and scheduled rebuilds
- Uses least-privilege permissions (`contents: read`)
- Does not interfere with the bot CI, releases, or other component services
- Does not expose secrets to pull request workflows

The workflow runs website type checking, tests, and build. It does not imply that every other component has independent CI.

## Testing

```bash
# Run website tests
bun run --filter @liora/website test

# Type check
bun run --filter @liora/website check

# Build
bun run --filter @liora/website build
```

Tests use mock Notion responses and do not require production API credentials for routine testing.

## Security

- Notion credentials are build-time only, never in browser bundles
- All rendered Notion content is HTML-escaped and sanitized
- URLs are validated (http/https only, no `javascript:` etc.)
- No arbitrary script execution from Notion embeds
- `.env` files are gitignored
- GitHub Actions uses least-privilege permissions

## Troubleshooting

### Build fails with "NOTION_API_KEY is required"

Copy `apps/website/.env.example` to `apps/website/.env` and add your Notion integration token.

### No pages generated from Notion

- Verify the integration has access to the root page (share the page with the integration)
- Check that `NOTION_ROOT_PAGE_ID` is correct
- Look for warning messages in the build output

### Media not downloading

Notion file URLs may expire. The build attempts to download them but may fail for large files
or expired URLs. External media URLs are preserved as-is.

### 404 for Notion pages

Notion pages are only generated when `NOTION_API_KEY` and `NOTION_ROOT_PAGE_ID` are set during
build. Without credentials, only the static pages (Home, Documentation, Engineering, Development,
Operations, and Governance) are generated.

## Maturity and known limitations

The website is an implemented static documentation application. Deployment, Notion content availability, and production behavior require separate verification.

- Notion databases and data sources are not yet supported (pages only)
- Nested toggles and table children are rendered but not fully interactive
- Media downloads are best-effort — failed downloads are skipped with a warning
- No live Notion preview — changes require a rebuild
- No deployment or live Notion ingestion was verified as part of documentation-only changes

## Contributing

Start with this README, then read [.github/CONTRIBUTING.md](../../.github/CONTRIBUTING.md) for the repository workflow. Keep website changes scoped to `apps/website` and its explicitly documented workflows. Run the website check, test, and build commands relevant to your change, and do not claim bot or unrelated component validation.

## License

Apache-2.0 — see the repository root [LICENSE](../../LICENSE) file.
