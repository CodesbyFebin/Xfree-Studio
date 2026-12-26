# RC3 — Deployment readiness and smoke tests

No deployment was performed from the development environment: publishing the
site needs the repository owner's Firebase/Hosting credentials, and the live
host is shared with the current production build. This page is the procedure
and the check list to run when deploying.

## What is in place

| Item | Where |
| --- | --- |
| Firebase Hosting config with cache headers | `firebase.json` — `/sw.js` no-cache, `/manifest.webmanifest` no-cache + manifest type, `/assets/**` immutable |
| Apache/Hostinger equivalents | `frontend/public/.htaccess` |
| Rust API container with the required token | `deploy/compose.yaml`, `deploy/.env.example` — `XFREE_API_TOKEN` is mandatory; the API refuses to start without it |
| Reverse proxy | `deploy/Caddyfile` — only `/health` is public; `/v1` and `/experimental` stay unproxied |
| Production smoke test | `frontend/e2e/smoke.mjs` (`npm run test:smoke`, `BASE_URL=…`) |

## Deploy procedure

1. Build and verify locally: `cd frontend && npm ci && npm run lint && npm run build && npm run test:unit && npm run test:e2e`.
2. Publish the Remote Config parameters (`cloud_ai_enabled=true` or leave it
   closed), see `docs/REMOTE-CONFIG.md`. With an empty template the deployed
   app stays closed by design.
3. Deploy: `firebase deploy --only hosting` (or the Hostinger upload described
   in `docs/HOSTINGER.md`). Hosting serves `frontend/dist`.
4. Run the smoke test against the deployed URL:

   ```bash
   cd frontend
   BASE_URL=https://xfree-studio.web.app npm run test:smoke
   ```

5. If the Rust API is deployed, set `XFREE_API_TOKEN` in `deploy/.env`
   (`openssl rand -hex 24`) and start `docker compose -f deploy/compose.yaml up -d`.
   Check `curl -s https://<api-host>/health`.

## What the smoke test checks

1. `/` answers 200 `text/html` with the app root and the `nosniff` /
   `Referrer-Policy` headers.
2. `/studio` answers 200 with the app shell.
3. `/manifest.webmanifest` is served as a manifest, parses, `start_url` is
   `/studio`, `display` is `standalone`, at least three icons.
4. `/sw.js` is served as JavaScript with a no-cache `Cache-Control`, contains
   the `xfree-studio-shell-` prefix and a 12-hex build id, and has no
   un-injected placeholders.
5. Every URL in the precache list answers 200.
6. A hashed `/assets/*` file is served with `immutable` and
   `max-age=31536000`.

The script was exercised locally against a static server that reproduces the
`firebase.json` header rules: 6/6 checks passed. It has **not** been run
against the live host.

## What is still unverified

- The live host after a deploy (headers, cache behaviour, the service worker
  update path in a real user's browser).
- Real cloud AI inference from the deployed origin (needs Firebase config and
  App Check on the domain).
- On-device inference on a device that has Gemini Nano (Chrome Prompt API).
- Native Android/iOS builds after the Capacitor 9 bump (`cap sync` was not run).
- Accessibility and performance measurements.
