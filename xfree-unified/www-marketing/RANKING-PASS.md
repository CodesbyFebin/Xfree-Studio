# Ranking pass — applied changes and measurements

Applied to the repaired 206-page build, following the search-authority-engine gates:
inspect first, change only what the evidence supports, never promise rankings.

## What changed

| Lever | Before | After |
| --- | --- | --- |
| Indexable pages | 206 | **105** (home + 53 docs + 51 glossary) |
| Sitemap | 206 URLs, listed noindexed pages | **105 URLs, exact parity with indexable** |
| Logo | 1,467 KB PNG on every page | **54.7 KB PNG / 14.1 KB WebP**, with `width`/`height` |
| Total deploy | 6.72 MB | **5.29 MB** |
| CSS | 206 inline blocks | one cached `/assets/site.css` (1.64 KB) |
| Internal links per page | median 12 unique | median 14, up to 56 on hubs |
| Structured data | `TechArticle` only | `Organization` + `WebSite` with stable `@id`, `Article`/`TechArticle`, `BreadcrumbList` |
| Body artefacts | `Canonical: /docs/…/` printed on 206 pages | removed |

### Why 101 pages are now `noindex,follow`

The graph cluster views (50) and blog slots (50) are the two sections with no unique
text of their own: the graph pages list pages that already exist, and the blog slots
have no dated events behind them. Indexing them adds 101 near-duplicates and dilutes
the 105 pages that describe real behaviour.

They remain crawlable (`follow`), still carry canonical tags, and are still linked —
so equity flows through them. Removing the `noindex` line re-indexes them whenever the
content is real.

### Why the image mattered

The logo was 1,600×1,600 at 1,467 KB, rendered at 120 px, on all 206 pages. That is a
guaranteed LCP penalty on every entry page and roughly 1.4 MB of the deploy. It is now
240 px (2× the display size) in WebP with a PNG fallback, and the intrinsic size is
declared so it cannot shift layout.

## What this does and does not do

It removes three things that reliably suppress rankings: duplicate pages competing
with each other, a sitemap advertising pages marked `noindex`, and a 1.4 MB image on
the critical path.

It does not fix the ceiling. The 105 indexable pages still measure **0.438 median
pairwise similarity** — template filler with the page name substituted. Consolidating
the index makes that problem easier to see, not smaller. No amount of technical work
moves a page that says nothing specific.

## Verification

- `npm run build` — passes, 6.92 s, 206 pages emitted
- sitemap ↔ indexable parity — 105 / 105, no orphan URLs
- `noindex` present on 101 pages, absent on 105
- one `<title>` and one `<meta name="description">` per page, all within limits
- logo referenced as `<picture>` with WebP + PNG, `width`/`height` set
- JSON-LD parses on every page: `@graph` with Organization, WebSite, and the page node

## Not done, deliberately

- No hreflang (single language).
- No `lastmod` in the sitemap — there are no real modification dates, and inventing
  them is worse than omitting them.
- No `llms.txt` or AI-specific files. They are not ranking requirements, and the site
  has no content worth feeding them yet.
- No redirect work: the legacy map lives in `public/_redirects` and is unchanged.
- Nothing deployed, submitted or merged. Build only.
