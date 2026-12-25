# Changelog

Notable user-facing changes are recorded here. The repository uses the existing Git history for earlier releases.

## Unreleased

### Added
- RC5 real integration qualification: Rust HTTP integration tests on CI (auth, token rotation, rate limit, audit log — 10/10), Android debug APK build and iOS simulator build jobs, ONNX WASM local inference via Transformers.js (Qwen2.5 0.5B q4, explicit download, Cache API storage, offline after install) with an English/Malayalam/offline benchmark job. See [docs/RC5-VERIFICATION.md](docs/RC5-VERIFICATION.md).
- RC4 production verification: browser E2E now also covers signed-receipt verification/tampering and the encrypted vault; axe-core accessibility audit (`npm run test:a11y`), performance measurement (`npm run test:perf`), Playwright cross-browser checks in CI (Chromium, Firefox, WebKit), and a release workflow that builds a CycloneDX SBOM, dist zip, SHA256SUMS and provenance attestation on a `v*` tag. See [docs/RC4-VERIFICATION.md](docs/RC4-VERIFICATION.md).
- Rust API hardening: token rotation (`XFREE_API_TOKEN_PREVIOUS`), a per-token rate limit (120 requests/min, 429 + Retry-After) and an audit log line per request (token hash, method, path, status).
- RC2.1: the Rust backend API now requires `XFREE_API_TOKEN` (≥ 24 characters) at startup and `Authorization: Bearer` on every `/v1` route and `/experimental/mcp`; authenticated requests are policy-evaluated (read-only allowed, mutating needs approval, privileged denied). New Studio "Rust backend (optional)" panel and typed client (`frontend/src/backend.ts`). See [docs/BACKEND.md](docs/BACKEND.md).
- RC2.2: multi-engine local inference — On-device mode uses the browser's built-in Chrome Prompt API (`LanguageModel`) directly when available, otherwise the Firebase AI Logic on-device path; a status line shows what the browser exposes. See `frontend/src/localEngine.ts`.
- RC3.1: dependency modernization — firebase 13.4 with @firebase/rules-unit-testing 6, Capacitor 9 family, lucide-react 1.87, @types/react 19.3.3, actions/checkout@v7, actions/setup-node@v7. See [docs/DEPENDENCY-REVIEW.md](docs/DEPENDENCY-REVIEW.md).
- RC3.2: production smoke test (`npm run test:smoke`, `BASE_URL=…`) and deploy configuration for the required API token. See [docs/RC3-READINESS.md](docs/RC3-READINESS.md).
- RC3.3: final evidence-based audit in [docs/MAX-AUDIT.md](docs/MAX-AUDIT.md).
- RC1 security and verifiable trust: natural-language credential and identifier detection in privacy routing; fail-closed Remote Config cloud policy with an explicit Retry policy control; export safety review with blocking patterns and content-bound approval for service workers; ES256 signed agent trust receipts with independent verification, replay guard and tamper detection; an AES-256-GCM encrypted local vault with PBKDF2-SHA-256 key derivation and retention expiry; script-based multilingual routing (including Malayalam); and a browser E2E job in CI (offline, update, policy and privacy-network checks). See [docs/RC1-SECURITY.md](docs/RC1-SECURITY.md).
- Offline app shell: a web app manifest, icons and a versioned service worker cache. After one online visit the Studio shell cold-loads offline, an update banner appears when a new build is ready, and an offline notice explains that AI inference needs a connection. See [docs/PWA.md](docs/PWA.md).
- Hybrid build-brief requests can retry through Firebase AI Logic Cloud when Gemini Nano preparation or a recognized local-model error fails, subject to per-prompt consent and privacy routing.
- The Studio can display an Automatic Fallback event and save successful inference history locally in the browser.
- Repository contribution templates, dependency update configuration, and release automation.
