# Liora Website

Public website and knowledge hub for the Liora project, built with Astro and statically generated.
Notion serves as the content management system for public documentation.

## Architecture

- **Framework:** Astro (static output)
- **Language:** TypeScript
- **Styling:** Custom CSS with design tokens (no framework)
- **Content:** Notion API (build-time ingestion only)
- **Search:** Pagefind (static, client-side)
- **Hosting:** Cloudflare Pages
- **Package:** `@liora/website` in the bun monorepo

## Project Structure

```
website/
├── public/           # Static assets (favicon, robots.txt)
├── src/
│   ├── components/   # Reusable Astro components
│   ├── layouts/      # Page layouts (Base, Docs)
│   ├── pages/        # Static and dynamic routes
│   ├── styles/       # Global CSS with design tokens
│   ├── lib/
│   │   └── notion/   # Notion API client, ingestion, block rendering
│   └── integrations/ # Astro integrations (sitemap)
├── tests/            # bun:test tests
├── astro.config.mjs
├── package.json
├── tsconfig.json
└── .env.example
```

## Local Development

```bash
# From the repository root
bun install

# Copy environment variables
cp website/.env.example website/.env
# Edit website/.env with your Notion credentials

# Start dev server
bun run --filter @liora/website dev

# Build for production
bun run --filter @liora/website build

# Preview production build
bun run --filter @liora/website preview
```

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `NOTION_API_KEY` | For Notion sync | Notion integration token. Never exposed to browser. |
| `NOTION_ROOT_PAGE_ID` | For Notion sync | Root Notion page ID to ingest. |
| `PUBLIC_SITE_URL` | No | Canonical site URL for SEO. Defaults to Cloudflare Pages URL. |

Copy `.env.example` to `.env` and fill in values. Never commit `.env`.

## Notion Integration

The Notion integration runs **at build time only**. Notion credentials are never exposed to
browser-side JavaScript, and the generated static site makes no Notion API requests.

### Setup

1. Create a Notion integration at https://www.notion.so/my-integrations
2. Share a Notion page with your integration (this is the root page)
3. Copy the integration token and root page ID to `website/.env`
4. Run `bun run --filter @liora/website build` to ingest content

### How it works

1. The build reads the configured root page from Notion
2. Child pages are discovered recursively (up to a max depth of 10)
3. Blocks are fetched with pagination (100 per request)
4. Supported block types are rendered to safe HTML
5. Notion-hosted media is downloaded and cached during the build
6. Static routes are generated from the page hierarchy

### Supported Block Types

Paragraphs, headings (h1-h3), bulleted/numbered lists, to-do lists, toggles, quotes, callouts,
dividers, code blocks, tables, images, videos, bookmarks, child pages, and rich text formatting.

Unsupported blocks are skipped gracefully. Arbitrary Notion HTML and embedded scripts are never
rendered — all content is escaped and sanitized.

### Media Handling

Notion-hosted file URLs expire. During static generation, supported media is downloaded and
stored in the build output. External media URLs are preserved. Signed Notion URLs are never
used as permanent public asset references.

## Content Publishing Workflow

1. Edit content in Notion (the root page shared with the integration)
2. Trigger a rebuild:
   - **Manual:** Push a commit or dispatch the website GitHub Actions workflow
   - **Scheduled:** Nightly rebuild via GitHub Actions (when configured)
   - **Deploy hook:** Cloudflare Pages deploy hook (when configured by maintainer)
3. The build fetches the latest Notion content and regenerates static pages
4. Cloudflare Pages deploys the new build

> **Note:** Notion page edits do NOT automatically trigger a deployment. A rebuild must be
> triggered explicitly.

## Cloudflare Pages Configuration

### Build settings

| Setting | Value |
|---------|-------|
| Framework preset | Astro |
| Build command | `bun run --filter @liora/website build` |
| Build output directory | `website/dist` |
| Root directory | (leave empty — repo root) |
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

Until the maintainer configures a custom domain, the site is served at the Cloudflare Pages
URL (e.g., `https://liora.pages.dev`). Update `PUBLIC_SITE_URL` and `robots.txt` accordingly.

## GitHub Actions

The website has an isolated workflow at `.github/workflows/website.yml`:

- Triggers on changes to `website/**`, `bun-workspace.yaml`, `bun.lock`
- Also supports manual dispatch and scheduled rebuilds
- Uses least-privilege permissions (`contents: read`)
- Does not interfere with runtime CI, releases, or WhatsApp services
- Does not expose secrets to pull request workflows

## Testing

```bash
# Run website tests
bun run --filter @liora/website test

# Type check
bun run --filter @liora/website check

# Build
bun run --filter @liora/website build
```

Tests use mock Notion responses and do not require production API credentials.

## Security

- Notion credentials are build-time only, never in browser bundles
- All rendered Notion content is HTML-escaped and sanitized
- URLs are validated (http/https only, no `javascript:` etc.)
- No arbitrary script execution from Notion embeds
- `.env` files are gitignored
- GitHub Actions uses least-privilege permissions

## Troubleshooting

### Build fails with "NOTION_API_KEY is required"

Copy `.env.example` to `.env` and add your Notion integration token.

### No pages generated from Notion

- Verify the integration has access to the root page (share the page with the integration)
- Check that `NOTION_ROOT_PAGE_ID` is correct
- Look for warning messages in the build output

### Media not downloading

Notion file URLs may expire. The build attempts to download them but may fail for large files
or expired URLs. External media URLs are preserved as-is.

### 404 for Notion pages

Notion pages are only generated when `NOTION_API_KEY` and `NOTION_ROOT_PAGE_ID` are set during
build. Without credentials, only the static pages (Home, Engineering, Development, Operations,
Governance) are generated.

## Known Limitations

- Notion databases and data sources are not yet supported (pages only)
- Nested toggles and table children are rendered but not fully interactive
- Media downloads are best-effort — failed downloads are skipped with a warning
- Search (Pagefind) requires a post-build step to index the generated HTML
- No live Notion preview — changes require a rebuild

## License

Apache-2.0 — see the repository root `LICENSE` file.
