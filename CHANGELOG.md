# Changelog

Notable user-facing changes are recorded here. The repository uses the existing Git history for earlier releases.

## Unreleased

### Added
- RC1 security and verifiable trust: natural-language credential and identifier detection in privacy routing; fail-closed Remote Config cloud policy with an explicit Retry policy control; export safety review with blocking patterns and content-bound approval for service workers; ES256 signed agent trust receipts with independent verification, replay guard and tamper detection; an AES-256-GCM encrypted local vault with PBKDF2-SHA-256 key derivation and retention expiry; script-based multilingual routing (including Malayalam); and a browser E2E job in CI (offline, update, policy and privacy-network checks). See [docs/RC1-SECURITY.md](docs/RC1-SECURITY.md).
- Offline app shell: a web app manifest, icons and a versioned service worker cache. After one online visit the Studio shell cold-loads offline, an update banner appears when a new build is ready, and an offline notice explains that AI inference needs a connection. See [docs/PWA.md](docs/PWA.md).
- Hybrid build-brief requests can retry through Firebase AI Logic Cloud when Gemini Nano preparation or a recognized local-model error fails, subject to per-prompt consent and privacy routing.
- The Studio can display an Automatic Fallback event and save successful inference history locally in the browser.
- Repository contribution templates, dependency update configuration, and release automation.
