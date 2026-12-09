# xfree.in — unified source

One repository, one build, one deploy tree. Marketing at the apex, Studio at `/studio/`.

```
www-marketing/        static marketing site — 207 pages, Vite MPA
app/                  XFree Studio — React + Firebase AI Logic, served at /studio/
firebase/             Firestore rules and indexes
scripts/build-all.mjs builds both, merges, regenerates discovery files, audits
firebase.json         one hosting target, no catch-all, /studio noindex
.content-hashes.json  content-hash registry for honest sitemap lastmod
```

## Build

```bash
node scripts/build-all.mjs
```

Installs what is missing, builds both applications, merges the Studio into
`www-marketing/dist/studio/`, regenerates `sitemap.xml` (with content-hash `lastmod`),
`robots.txt` (with `Content-Signal`), `llms.txt`, `content-index.json` and
`discovery metadata, then audits and exits non-zero on any failed gate.

## Why this exists as a script

A marketing-only build silently deletes `dist/studio/`. The merge, the link prefixing and
the discovery files must be part of the build, not a manual step, or the next deploy ships
a site without its application.

## Application changes for the subpath

| File | Change |
| --- | --- |
| `app/vite.config.ts` | `base: '/studio/'` |
| `app/scripts/prerender-seo.mjs` | canonical host `https://xfree.in`, `/studio` prefix, `/` and `/studio` collapsed to one entry |
| `app/scripts/prefix-studio-links.mjs` | new: rewrites internal `href` to `/studio/…` after prerender (247 links, idempotent) |

## Gates enforced by the build

- every sitemap URL resolves to a built file
- no Studio page links outside `/studio/`
- every page has a canonical on `https://xfree.in`
- `404.html` exists
- the sitemap carries `lastmod`

## Serving Markdown and MCP

Build the unified release first. Then run `npm --prefix server ci` and
`npm --prefix server start`. The server also runs from the Dockerfile in this
directory on port 8080 by default.

- Public indexed pages respond to `Accept: text/markdown`. HTML remains the
  default representation, and negotiated responses carry `Vary: Accept`.
- `POST /mcp` provides stateless Streamable HTTP access to the public indexed
  documentation. The server advertises read-only resources.
- `GET /healthz` reports server availability.

The production domain must reach this server for negotiated page URLs.
Firebase Hosting serves matching static files before applying Cloud Run
rewrites. A rewrite can route a dedicated endpoint such as `/mcp`, while
canonical-page negotiation requires serving those URLs through the dynamic
origin. The Firebase configuration in this directory deploys the static site.

## Hosting and ownership

Confirm the production Firebase project and Hosting site before assigning the
`site` deploy target. Use a Hosting preview to verify redirects, the Studio
response headers, static assets, and HTTP 404 status before a live release.

To stage IndexNow, set `XFREE_INDEXNOW_KEY` and run
`node scripts/indexnow.mjs stage` after building. Deploy the staged output to
the canonical host. Then run `node scripts/indexnow.mjs submit /changed-route/`
with changed URLs from the public content index. The script verifies the deployed
key file before sending any submission.

The generated site leaves out Organization markup and disclosure contact
metadata while verified identity and contact details are unavailable.
