# Offline app shell (PWA)

XFree Studio ships a web app manifest and a service worker so the workspace
shell opens without a connection after one online visit. This page describes
what is cached, how versions are handled, and what stays network-only.

## Files

| File | Role |
| --- | --- |
| `frontend/public/manifest.webmanifest` | Installable app metadata: name, `start_url: /studio`, standalone display, theme colour, icons. |
| `frontend/public/icons/` | 192 and 512 app icons plus a maskable 512 icon and a 180 apple-touch icon, all derived from `x-logo-cutout.png`. |
| `frontend/public/sw.js` | Service-worker template. Two placeholders are filled at build time. |
| `frontend/scripts/build-sw.mjs` | Post-build step that injects the precache list and build id into `dist/sw.js`. |
| `frontend/src/pwa.ts` | Registers `/sw.js` in production builds and surfaces the "new version" prompt. |
| `frontend/tests/pwa.test.ts` | Unit tests for the manifest, the worker template and the injection script. |

`npm run build` runs `vite build` → `scripts/prerender-seo.mjs` → `scripts/build-sw.mjs`.
The last step must stay last: the precache list includes the prerendered HTML
pages, so it has to run after prerendering.

## Caching policy

| Request | Strategy |
| --- | --- |
| Same-origin page navigation (`request.mode === 'navigate'`) | Network first, cached page second, cached app shell (`/index.html`) third, a small built-in offline page last. |
| Same-origin static assets (`/assets/*`, icons, manifest, images) | Cache first, network fallback. Vite content-hashes `/assets/*`, so a new build means a new URL. |
| Cross-origin requests (Firebase AI Logic, Firestore, App Check, gstatic, anything else) | Not intercepted. Straight to the network, never cached. |
| `/v1/`, `/api/`, `/health` (local Rust backend, live APIs) | Not intercepted. |
| Any request with an `Authorization` header | Not intercepted. |
| Non-GET requests | Not intercepted. |
| `/sw.js` itself | Not intercepted. |

Precached at install: every built `.html` page (mapped to its route), all
`/assets/*` JS and CSS, `/icons/*`, and `/manifest.webmanifest`. Large media
(`x-logo-cutout.png`, the OG images) is left to the runtime cache and is stored
the first time it is used.

## Versioning and updates

`build-sw.mjs` hashes every file in `dist` and uses the first 12 hex characters
as the build id. The cache name is `xfree-studio-shell-<buildId>`.

- Any change to any built file changes the id, so a deploy produces a new cache
  name.
- A new worker installs and then waits. It does not call `skipWaiting()` on its
  own, so an open tab never runs new JavaScript against old cached assets.
- `pwa.ts` sees the waiting worker and the page shows a banner:
  "A new version of XFree Studio is ready — Reload to update". Clicking it posts
  `SKIP_WAITING`; the `controllerchange` handler then reloads the page once.
- On activation the worker deletes every cache with the same prefix except the
  current one, so old builds do not accumulate.

## Offline behaviour in the UI

When the browser reports `offline`, the app shows a banner stating that the
workspace still works and that AI inference needs a connection. AI inference is
not cached and is not available offline: a cloud request fails and the normal
error path reports it. Local starter generation, file editing, preview and JSON
export are unaffected.

## Verifying locally

```bash
cd frontend
npm run build
npm run preview
```

Then in Chrome DevTools: Application → Service Workers shows the worker
activated; Application → Cache Storage shows `xfree-studio-shell-<buildId>`.
Tick Network → Offline and reload `/studio`: the workspace shell should render.
`npm run test:unit` covers the manifest, the worker template and the injection
script.

## Limits

- The first visit needs a network connection; there is no offline first load
  before the worker is installed.
- The cache holds one build per device. Switching builds offline is not possible.
- The worker does not cache AI responses, inference history or Firestore data;
  those keep their existing local-storage and Firebase behaviour.
- Service workers require HTTPS (or localhost). The Hostinger `.htaccess` and
  Firebase Hosting headers send `Cache-Control: no-cache` for `/sw.js` so a new
  worker is picked up promptly.
- This worker is the app's own shell. Service workers inside AI-generated
  starter projects are a separate review question and are not covered here.
