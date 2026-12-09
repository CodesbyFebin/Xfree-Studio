# Release notes — build gates now pass end to end

Verified on the asset-fixed source, after one correction to the prerender.

## Gate results

```
ok   sitemap parity: 106 URLs
ok   studio links stay in /studio
ok   canonical host: https://xfree.in
ok   404 page present
ok   sitemap lastmod: 0 page(s) changed this build

BUILD OK — 106 indexable, 101 excluded, 20 studio pages
```

Asset validator: `{"checked": 98, "errors": []}`.

## What your stricter canonical gate caught

The gate compares the canonical against `SITE + '/' + relative-path`. For the 19 Studio
sub-pages that is `https://xfree.in/studio/features/hybrid-ai/` — with a trailing slash,
because `firebase.json` sets `trailingSlash: true`. My prerender emitted the canonical
**without** the slash:

```
https://xfree.in/studio/features/hybrid-ai     ← emitted
https://xfree.in/studio/features/hybrid-ai/    ← served
```

The gate was right and the prerender was wrong. A canonical that differs from the served
URL by one character is still a different URL. Fixed in `app/scripts/prerender-seo.mjs`:
the route is normalised to a single trailing slash before the canonical is built.

## Your asset finding

Confirmed and fixed: 19 built Studio pages referenced `/x-logo-cutout.png` while the file
ships at `/studio/x-logo-cutout.png`. The three React sources now use the prefixed path,
the file resolves at 1.5 MB, and `check-studio-assets.mjs` reports 98 checked, 0 errors.

## Still not done

| Item | Why |
| --- | --- |
| Markdown content negotiation | needs a server; static Hosting cannot vary by `Accept` |
| MCP server + card | needs a server and handlers that exist |
| Organization schema completion | needs verified legal name, address, contact — not invented |
| IndexNow | needs key-file ownership on the live domain |
| Live HTTP verification | needs a deploy |
| Browser regression | needs a browser |

## Git

`release/search-authority` exists on the remote with one commit ahead of `main`
(`300410a`, a docs file only). Write access works from your connector; it is still denied
from this environment — `git push --dry-run` returns 403 today. So the source here has to
be committed from your side.
