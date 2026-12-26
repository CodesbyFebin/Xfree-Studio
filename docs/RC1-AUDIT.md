# RC1 production-readiness audit (provisional)

Date: 2026-12-26 · Branch: `upgrade/ultimate-max-5` (PR #49) · Baseline commit
audited: `576fc31` (offline PWA), then this turn's RC1 security commits on top.

This audit lists what was actually checked, with the command or source that
supports each claim, and what was not. The score below is evidence-based and is
**not** 100/100.

## 1. Baseline re-verification (`576fc31`)

| Claim | Evidence | Result |
| --- | --- | --- |
| Branch head is `576fc31` | `git log --oneline -1 origin/upgrade/ultimate-max-5` | confirmed |
| Four CI runs passed on that commit | Verify push `51827891306`, Verify PR `51827899876`, Security push `51827891310`, Security PR `51827899780` | all `success` |
| PR #49 open and draft | `gh pr view 49` | confirmed |

## 2. What this turn verified locally

Environment: Debian 12 sandbox, Node 20.20.2, npm 10.8.2, TypeScript 5.9.3,
Vite 6.4.6, headless Chrome for Testing 158.

| Check | Command | Result |
| --- | --- | --- |
| Type check | `npm run build` (starts with `tsc --noEmit`) | pass |
| Lint | `npm run lint` | pass, 0 problems |
| Unit tests | `npm run test:unit` | 52/52 pass |
| Production build | `npm run build` | pass: 20 SEO pages + Studio prerendered, service worker injected (33 precached URLs, cache `xfree-studio-shell-<12 hex>`) |
| Browser E2E | `npm run test:e2e` (headless Chromium, `frontend/e2e/run.mjs`) | 6/6 pass |
| Dependency compatibility | fresh install + build + unit tests for three Dependabot groups | see [DEPENDENCY-REVIEW.md](DEPENDENCY-REVIEW.md) |

New unit tests added this turn: `privacy-routing` (7), `policy` (6),
`project-safety` (5), `receipts` (9), `vault` (6), `language` (4) — 37 new
tests, 52 in total.

E2E checks (real browser against `frontend/dist`): service worker activation
and versioned precache; fail-closed policy strip; a credential prompt with
cloud consent making no request to a cloud AI host; offline cold reload of
`/studio`; update banner and cache swap on a new build id; manifest link.

## 3. Not verified in this turn

- **Live deployment**: no deploy was made. Hosting headers for `/sw.js`,
  `/manifest.webmanifest` and `/assets/**` are in `firebase.json` and
  `.htaccess` but were not observed on a live host. Production smoke tests are
  outstanding.
- **Real cloud AI inference**: this sandbox has no Firebase config, so no
  consented cloud request was made. The previous evidence record
  (`docs/EVIDENCE.md`) still stands for the cloud path.
- **On-device Gemini Nano**: no supported device; still unverified. Multilingual
  routing is unit-tested; per-language on-device support is untested.
- **Firestore rules emulator** (`npm test`): needs `firebase-tools` and Java,
  not available here. It runs in the CI `frontend` job.
- **Rust backend**: no Rust toolchain in this sandbox; the backend was not
  changed. Permission-controlled backend integration remains for RC2, as does
  the release plan states.
- **Native builds**: Capacitor 9 compatibility was tested by install + web
  build only; `frontend/android` and `frontend/ios` were not rebuilt.
- **Accessibility audit**: new panels were not run through an a11y checker.
- **Performance**: no bundle or runtime performance measurement.

## 4. Provisional score against the 100-point rubric

| Category | Target | Provisional | Why |
| --- | --- | --- | --- |
| Functional completeness | 20 | 15 | Offline shell, policy, export review, receipts, vault, multilingual routing done; Rust integration, device inference and deployment remain. |
| Security and privacy | 20 | 15 | Client-side hardening with tests; detection is heuristic, receipt issuer is self-signed, policy is a UX boundary (App Check is the server boundary). |
| Real AI integrations | 15 | 9 | Unchanged this turn; cloud path evidence is historical, on-device unverified. |
| Automated testing | 10 | 8 | 52 unit tests + 6 browser E2E in CI; component-level tests and AI-path E2E missing. |
| UI/UX and accessibility | 10 | 6 | New policy strip, review tab, receipt card and vault panel; no accessibility audit. |
| Offline functionality | 10 | 9 | Versioned cache, offline cold load, update flow verified; first visit needs a connection. |
| Performance | 5 | 2 | Not measured. |
| Deployment and reliability | 5 | 2 | No live verification this turn. |
| Documentation and SEO | 5 | 4 | RC1 security, dependency review, PWA and Remote Config docs updated. |
| **Total** | **100** | **70** | Provisional, evidence-based, not 100/100. |

## 5. Conditions before merge

1. CI on the new head is green (Verify: rust, frontend, e2e; Security).
2. A reviewer reads [RC1-SECURITY.md](RC1-SECURITY.md) limits and
   [DEPENDENCY-REVIEW.md](DEPENDENCY-REVIEW.md).
3. Publish the Remote Config parameters (`cloud_ai_enabled=true`) before
   deploying, otherwise cloud AI stays closed by design.
4. Explicit approval from the repository owner — PR #49 stays open and draft
   until then.
