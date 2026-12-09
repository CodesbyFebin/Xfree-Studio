# Deploy — www.xfree.in

Two hosting targets, two origins. This is Option B: the marketing site and the Studio
application stay on their existing origins.

| Origin | Serves | Indexing |
| --- | --- | --- |
| `www.xfree.in` | marketing, docs, blog, glossary, graph | indexable, 106 sitemap URLs |
| `app.xfree.in` | the Studio application | `X-Robots-Tag: noindex, follow` |
| `www.xfree.in/studio` | 302 → `https://app.xfree.in/studio` | — |

## Build

```bash
cd www-marketing
npm ci
npm run build      # → dist/, 207 pages
```

## Why 207 files and 106 sitemap URLs

101 pages are built but deliberately excluded from the sitemap: 50 knowledge-graph
cluster views and 51 blog pages that carry no unique text of their own. They are
`noindex,follow`, still crawlable and still linked. Advertising 101 near-duplicates
alongside 105 real pages is the defect this exclusion removes.

This is not a missing-page error. It is the indexing decision.

## Verify before promoting

```bash
# 1. every sitemap URL exists in the build
node -e "const fs=require('fs');const s=fs.readFileSync('dist/sitemap.xml','utf8');const u=[...s.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1].replace('https://www.xfree.in',''));const miss=u.filter(p=>!fs.existsSync('dist'+p+'index.html'));console.log('sitemap',u.length,'missing',miss.length);"

# 2. no duplicate titles
grep -rho '<title>[^<]*</title>' dist --include="*.html" | sort | uniq -d | head
```

## Routing rules

- Marketing has **no catch-all rewrite**. Unknown paths return `404.html` with a real 404.
- `/studio` is a **302** to `app.xfree.in` while the destination is unproven. Change it to
  301 only after `app.xfree.in/studio` is confirmed returning 200.
- The five legacy 301s: `/how-it-works`, `/pillars`, `/guides`, `/updates`, `/contribute`.
- Retired pages (nine language clones, two unbuilt tools) are simply not built; they 404.
  Firebase cannot return 410 from a config rule — its redirect `type` must be 3xx.

## After the first deploy

1. `curl -I https://www.xfree.in/how-it-works` → expect `301`
2. `curl -I https://www.xfree.in/studio` → expect `302` to app.xfree.in
3. `curl -I https://www.xfree.in/nonexistent-test-page` → expect `404`
4. `curl -I https://app.xfree.in/studio` → expect `200` and `x-robots-tag: noindex, follow`
5. Submit `https://www.xfree.in/sitemap.xml` in Search Console — 106 URLs

## Rollback

The site is static: redeploy the previous `dist/` or revert the commit. No data migration
is involved.

## Deferred

Single-origin migration of the Studio to `www.xfree.in/studio`. It needs `base: '/studio/'`,
prefixing eight absolute anchors in the app, and moving its prerendered routes. The app has
no client router, so there is no `basename` to set. Do it as a separate, tested upgrade
after the judging window.
