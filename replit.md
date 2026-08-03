# Azzurro Hotels Review Intelligence Platform

A hotel operations dashboard that collects, analyses, and surfaces actionable insights from Booking.com guest reviews across four Sydney properties. Built for non-technical hotel operations staff.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port from `$PORT`, defaults to 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)

### Required env
- `DATABASE_URL` — Postgres connection string (auto-provisioned by Replit)

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- AI: OpenAI via Replit AI Integrations (review classification + insight generation)
- Scraper: HTTP-based (node-fetch + cheerio HTML parsing), graceful fallback to seed data
- Frontend: React + Vite (hotel-dashboard artifact)
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where Things Live

| Path | Purpose |
|------|---------|
| `lib/db/src/schema/` | Single source of truth for all DB tables |
| `lib/api-spec/openapi.yaml` | OpenAPI contract — edit here, then run codegen |
| `lib/api-client-react/src/generated/` | Generated React Query hooks — do not edit manually |
| `artifacts/api-server/src/routes/` | Express route handlers |
| `artifacts/api-server/src/services/scraper/` | Review collection pipeline |
| `artifacts/api-server/src/services/ai/` | Review classifier + insight generator |
| `artifacts/api-server/src/services/analytics/` | SQL aggregation helpers |
| `artifacts/hotel-dashboard/src/` | React frontend (to be created) |

## Properties

| # | Property | Location | Booking.com URL |
|---|---------|---------|-----------------|
| 1 | Olympic Hotel Paddington | Paddington, Sydney NSW | [Link](https://www.booking.com/hotel/au/olympic-paddington.html) |
| 2 | Venus Hotel Potts Point | Potts Point, Sydney NSW | [Link](https://www.booking.com/hotel/au/venus-potts-point-sydney.html) |
| 3 | Venus Surry Hills | Surry Hills, Sydney NSW | [Link](https://www.booking.com/hotel/au/venus-surry-hills.html) |
| 4 | Chateau de Venus Darling Harbour | Darling Harbour, Sydney NSW | [Link](https://www.booking.com/hotel/au/chateau-de-venus.html) |

## Database Schema

Five tables with clear ownership:

| Table | Purpose |
|-------|---------|
| `properties` | The four hotel properties — source of truth for names and URLs |
| `reviews` | Individual guest reviews collected by the scraper |
| `review_topics` | AI-classified operational topics per review (1–3 per review) |
| `insights` | AI-generated weekly business summaries per property or portfolio-wide |
| `scraper_runs` | Audit log of every scraper execution (status, count, errors) |

## Architecture Decisions

- **PostgreSQL over MongoDB** — Review analytics (weekly averages, GROUP BY property, trend comparisons) are SQL-native. MongoDB's aggregation pipeline would be significantly more complex for the same queries. `JSONB` on `reviews.metadata` handles scraper extras without losing relational structure.
- **Scraper decoupled from API** — The scraper writes to the DB; the API reads from it. Neither depends on the other at runtime. This means a scraper failure never impacts the dashboard.
- **AI runs as a background step** — Classification and insight generation happen after reviews are stored, not in the API request path. This keeps API latency predictable.
- **External ID deduplication** — Reviews are deduplicated by a SHA-256 hash of (propertyId + reviewer + date + text). Re-running the scraper is safe — no duplicate records.
- **Seed data as graceful fallback** — When Booking.com blocks scraping (bot detection, CAPTCHA), the app degrades gracefully using pre-seeded realistic data rather than failing.

## Scraper Design & Limitations

**Approach:** HTTP-based scraper using `node-fetch` + `cheerio` to parse Booking.com HTML review pages.

**Why not Playwright/Puppeteer?** Headless browsers are more detectable, slower to start, and overkill for structured HTML parsing. HTTP fetch + cheerio is lighter and faster for pages that render critical content server-side.

**Known limitations:**
- Booking.com's Terms of Service prohibit automated scraping. In production, a licensed data partnership or an official API (if/when available) should replace this.
- Bot detection (Cloudflare, JS challenges, CAPTCHA) will block sustained scraping. The scraper implements exponential backoff and user-agent rotation, but is not guaranteed to succeed.
- Page structure changes will break the scraper. CSS selectors are documented and isolated in `booking-scraper.ts` to make updates easy.
- Review pages are JavaScript-rendered in some configurations; the HTTP scraper handles static HTML only.

## Product

- **Dashboard** — KPI cards (weekly average, week-over-week change), rating trend charts, property comparison, positive/negative sentiment trends
- **Review Feed** — Searchable, filterable list of all reviews with property, date, and rating filters
- **AI Insights** — Weekly auto-generated business summaries by operational topic (cleanliness, noise, check-in, etc.)
- **Property Comparison** — Side-by-side performance view across all four properties

## User Preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Run `pnpm --filter @workspace/db run push` after any schema change before starting the API server
- Scraper requires realistic delays between requests to avoid rate limiting — do not remove `sleep()` calls
- AI classification uses OpenAI via Replit AI Integrations — no API key needed in development
- `date(..., { mode: "string" })` columns return `YYYY-MM-DD` strings — do not convert to `Date` objects

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- See `lib/db/src/schema/` for all table definitions
- See `artifacts/api-server/src/services/scraper/booking-scraper.ts` for scraper implementation
