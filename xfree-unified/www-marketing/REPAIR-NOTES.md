# Repair pass — what changed and what did not

Applied to the 206-page static build. Rebuild with `npm install && npm run build`.

## Fixed

| Issue | Before | After |
| --- | --- | --- |
| Inline CSS duplicated per page | 206 blocks, ~1.6 kB each | one `/assets/site.css`, hashed |
| Titles | `Glossary Llm \| XFree`, 206 unique but malformed | 206 unique, 0 over 62 chars, correct acronyms |
| Meta descriptions | template dump: "1800+ words, FAQ, UGC" | 206 unique, all 50–160 chars |
| Canonical | `{BASE_URL}{path}/` printed as body text on the home page | resolved, self-referential on all pages |
| Fabricated testimonials | 206 "Community Notes" blocks, 615 quotes attributed to named people in Kochi, Bengaluru, Mumbai, Delhi, Chennai | removed entirely |
| False inventory | "400+ TOOLS", "55 PILLAR HUBS", "10 tools, 3 stories, rating" | qualitative, no invented counts |
| Template artefacts | "1800+ words", "UGC", "Interlink silo", circular TL;DR card (1,640 occurrences) | removed |
| Structured data | `TechArticle` everywhere, junk description | `WebSite` + `Organization` on home, `TechArticle`/`Article` elsewhere, `BreadcrumbList` on every page |
| 404 | none | `/404.html`, `noindex` |
| Footer year | © 2024 | © 2026 |

Verified after rebuild: 206 pages, 206 unique titles, 206 unique descriptions, sitemap 206 URLs with exact parity against built files, zero leftover placeholders.

## Not fixed, and cannot be fixed by script

The page bodies. They are template filler:

- median **3,868 words** per page, ~797,000 words total
- median pairwise similarity **0.438** (target: below 0.25; no pair above 0.40)
- every page repeats the same section structure with the page name substituted

The repair made the shell correct and the claims honest. It did not make the content worth indexing. That requires writing the pages, in the four section shapes, starting with the 20 docs pages.

## Recommendation

Do not submit this build to Search Console for indexing until at least the docs section is rewritten. A technically clean set of 206 near-identical pages is more likely to be indexed than the previous version, which makes the duplicate problem more visible, not less.
