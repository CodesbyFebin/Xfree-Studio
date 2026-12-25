# Ultimate MAX 5.0 — final audit (RC3.3)

Date: 2026-12-26 · Branch `upgrade/ultimate-max-5` · PR #49 (draft, open)

This audit lists what was verified with reproducible evidence, what was not,
and the conditions before merge. It is deliberately conservative: a claim is
listed as verified only when a command, a CI run or a source file supports it.

## 1. Milestones on the branch

| Phase | Commit | State |
| --- | --- | --- |
| Privacy hardening (first pass) | `bf5c72d`, `fafd2c4` | done, CI green |
| Offline PWA shell | `576fc31` | done, CI green |
| RC1.1–RC1.6 security and verifiable trust | `cb03571` | done, CI green |
| RC3.1 dependency modernization | `fed3d6f` | done, CI green |
| RC2.1 authenticated Rust backend API | `9109979` (+ `849d866` fmt) | done, CI green |
| RC2.2 multi-engine local inference | `b134dd5` | done, CI green |
| RC3.2 deployment readiness | this commit | smoke script + deploy config |
| RC3.3 final audit | this commit | this document |

`main` is untouched. PR #49 is draft and was not merged.

## 2. Evidence

### CI on `b134dd5` (head before this audit commit)

Verify (push `51839418716`, PR `51839425124`) and Security (push `51839418757`,
PR `51839425137`) — all success. The Verify workflow runs:

- `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`
- `npm ci`, `npm run lint`, `npm run build`, `npm test` (unit tests + Firestore rules emulator)
- `e2e` job: `npm run build`, `npm run test:e2e` in headless Chrome

### Local checks (sandbox: Node 20.20.2, TypeScript 5.9.3, Vite 6.4.6, headless Chrome 158)

| Check | Result |
| --- | --- |
| `npm run lint` | clean |
| `npm run build` (tsc + vite + prerender + service-worker injection) | pass, 21 HTML pages, 33 precached URLs |
| `npm run test:unit` | 63/63 pass |
| `npm run test:e2e` | 6/6 pass |
| `npm run test:smoke` against a local header stand-in | 6/6 pass |

Unit test files: `privacy-routing`, `max-privacy`, `privacy-ai`, `policy`,
`project-safety`, `receipts`, `vault`, `language`, `local-engine`, `backend`,
`pwa`, plus `firestore.rules.test.mjs` (runs in CI with the emulator).

### What the new tests cover

- Privacy routing: natural-language credentials, tokens, Luhn cards, Aadhaar/PAN,
  restricted labels, non-matches.
- Policy: closed by default, open only on a confirmed fetch, stale closes,
  model allowlist.
- Export safety: clean template, service-worker approval bound to content,
  blocking patterns, warnings, docs not scanned.
- Receipts: verify, tamper, forged decision, trusted issuer list, key-id
  mismatch, expiry, replay, malformed.
- Vault: round-trip, wrong passphrase, tampering of ciphertext/IV/metadata,
  retention expiry, limits, fresh salt/IV.
- Language: Malayalam and nine other Indian scripts, mixed prompts.
- Local engine: Prompt API probe states, engine choice, session lifecycle.
- Backend client: URL normalisation, bearer header, 401/403 mapping, unreachable.

### Dependency modernization (RC3.1)

Applied and verified locally and in CI: firebase 13.4 + rules-unit-testing 6
(together), Capacitor core/android/ios/cli 9, lucide-react 1.87,
@types/react 19.3.3, actions/checkout@v7, actions/setup-node@v7. Details and
the Dependabot mapping: [DEPENDENCY-REVIEW.md](DEPENDENCY-REVIEW.md).

### Rust backend (RC2.1)

`XFREE_API_TOKEN` (≥ 24 chars) is required at startup; `/v1/*` and
`/experimental/mcp` require `Authorization: Bearer`; the comparison is
constant-time; authenticated requests are policy-evaluated (read-only allow,
mutating → 403 `approval_required`, privileged deny). Three unit tests in the
API crate. Verified by CI (`cargo fmt`, `clippy -D warnings`, `cargo test`) —
the sandbox has no Rust toolchain. Details: [BACKEND.md](BACKEND.md).

## 3. Not verified

- **Live deployment**: no deploy was made and the smoke test was not run
  against the live host. See [RC3-READINESS.md](RC3-READINESS.md).
- **Real cloud AI inference** from a configured build (no Firebase config in
  the sandbox). The earlier evidence in `docs/EVIDENCE.md` still stands for
  the cloud path before the fail-closed change.
- **On-device inference**: no device with Gemini Nano / the Prompt API was
  available. The multi-engine path is unit-tested with a fake `LanguageModel`;
  a real `prompt()` call has not been observed.
- **Firestore rules emulator locally** (runs in CI, passed on `fed3d6f` and
  later heads).
- **Native Android/iOS builds** after Capacitor 9: `cap sync` and a native
  build were not run.
- **Accessibility and performance**: not measured.
- **Rust API end-to-end against a running server**: compiled and unit-tested
  in CI, but no live `curl` against a running instance was captured here.

## 4. Evidence-based readiness

| Category | Evidence | Status |
| --- | --- | --- |
| Functional completeness | PWA, policy, export review, receipts, vault, multilingual, local engines, backend client, E2E | implemented; native builds and live deploy outstanding |
| Security and privacy | heuristic detection, fail-closed policy, export gates, signed receipts, encrypted vault, authenticated API | implemented client-side + API auth; App Check remains the server boundary |
| Real AI integrations | cloud path evidence is historical; device path unverified | partial |
| Automated testing | 63 unit, 6 E2E in CI, rules emulator in CI, Rust tests in CI | strong |
| UI/UX and accessibility | new panels, no a11y audit | partial |
| Offline functionality | versioned cache, offline cold load, update flow (unit + E2E) | strong |
| Performance | not measured | outstanding |
| Deployment and reliability | headers, smoke script, deploy docs | not verified live |
| Documentation | RC1-SECURITY, PWA, BACKEND, REMOTE-CONFIG, DEPENDENCY-REVIEW, RC3-READINESS, this audit | complete for what exists |

A single numeric "production readiness" figure would be subjective; the
verifiable statement is the table above and the evidence behind it.

## 5. Merge gate

1. CI green on the final head (Verify: rust, frontend, e2e; Security).
2. Owner review of the limits in [RC1-SECURITY.md](RC1-SECURITY.md),
   [BACKEND.md](BACKEND.md) and this audit.
3. A deployed smoke run (`BASE_URL=… npm run test:smoke`) on the real host.
4. Explicit merge approval from the repository owner. PR #49 stays draft until
   then.
