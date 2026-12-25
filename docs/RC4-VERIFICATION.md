# RC4 — Production verification

This page records the release-verification gates for Ultimate MAX 5.0, what
was executed here, and what is still open. Nothing is marked done without an
artifact behind it.

Environment limits of the development sandbox: no Rust toolchain, no Android
SDK, no Xcode, no Firefox/WebKit binaries, no Firebase credentials, and the
live host `xfree-studio.web.app` is not reachable (egress not allowlisted).
Rust and cross-browser checks therefore run in CI, which has the toolchains.

## Gate status

| # | Gate | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Independently verify PR #49 head and CI | done | head `c393605` (then this commit); Verify + Security on push and pull_request: success |
| 2 | Real authenticated Rust HTTP endpoints | in CI only | Rust code compiled, clippy `-D warnings`, `cargo test` in CI; no live `curl` was captured (no Rust toolchain or container in the sandbox) |
| 3 | Vault and signed-receipt tampering tests | done | unit tests (vault 6, receipts 9) and new browser E2E checks: receipt verifies in Web Crypto, tamper → INVALID; vault encrypts/restores and the passphrase is not stored |
| 4 | Real Firebase cloud inference | blocked | no Firebase config/App Check token in the sandbox; not run |
| 5 | Zero unauthorized cloud inference requests | done (in the build under test) | E2E + cross-browser check: credential prompt with consent on makes no request to a cloud AI host; fail-closed policy strip verified |
| 6 | Real local model inference | blocked | no device with Gemini Nano / Prompt API; the multi-engine path is unit-tested with a fake engine only |
| 7 | Malayalam inference benchmark | blocked | needs a real local or cloud model; script detection is unit-tested |
| 8 | Android APK | blocked | no Android SDK/JDK in the sandbox; Capacitor 9 web tests pass |
| 9 | iOS target | blocked | no Xcode in the sandbox |
| 10 | Chromium, Firefox, WebKit tests | CI job added | `cross-browser` job: `npx playwright install --with-deps chromium firefox webkit`, then `npm run test:cross-browser`; Chromium passed locally (7/7), Firefox/WebKit pending CI |
| 11 | Accessibility | done for 4 pages | `npm run test:a11y` (axe-core, WCAG 2.0/2.1/2.2 A+AA): 0 violations on landing, Command, Projects and Know Your Agent; one serious finding (label-content-name-mismatch on the landing brand link) was fixed |
| 12 | Performance benchmarks | done (localhost) | `npm run test:perf`: bundle sizes and navigation timings — see below |
| 13 | Deployed headers and live smoke | blocked | no deploy credentials; `npm run test:smoke` was exercised against a local header stand-in (6/6) |
| 14 | SBOM, checksums, signed provenance | prepared | CycloneDX SBOM generation verified locally (CycloneDX 1.7, 403 components); release workflow builds the SBOM, dist zip, SHA256SUMS and runs `actions/attest-build-provenance` on a `v*` tag |
| 15 | Independent final audit | this document + MAX-AUDIT.md | — |

## Performance numbers (localhost, headless Chromium, cold cache)

| Page | TTFB | FCP | LCP | Load | Transfer |
| --- | --- | --- | --- | --- | --- |
| `/` | 11 ms | 348 ms | 496 ms | 198 ms | 38 KB (4 requests) |
| `/studio` | 5 ms | 152 ms | 284 ms | 220 ms | 5 KB (4 requests) |

Bundle: JS 1283 KB raw / 343 KB gzip, CSS 74 KB raw / 16 KB gzip. These are
local measurements of a synthetic build, not field data. The JS is dominated
by the Firebase SDK; lazy route chunks load after the shell.

## Security hardening in this milestone

- **Rust API**: token rotation via `XFREE_API_TOKEN_PREVIOUS` (accepted next to
  the current token, both compared in constant time), a fixed-window rate limit
  of 120 requests per minute per token (429 + `Retry-After`), and an audit log
  line per request carrying a hash of the token (never the token), method,
  path and status.
- **Remote Config**: remains a client-side UX boundary; App Check enforcement
  at Firebase AI Logic is the server-side boundary (unchanged, documented).
- **Receipts/vault**: tamper and replay checks re-verified in a real browser
  (E2E) in addition to the unit tests.

## What is still not claimed

- No production deployment, no live smoke run, no live cloud or local model
  inference, no native builds, no Firefox/WebKit result yet (CI job pending).
- No numeric readiness score. The gates above are the statement.
