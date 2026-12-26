# RC1 — Security and verifiable trust

This page describes the RC1 security work on `upgrade/ultimate-max-5` (PR #49)
and states what each part does and does not prove.

| Area | Module | Tests |
| --- | --- | --- |
| Privacy routing (natural-language credentials, identifiers, tokens) | `frontend/src/privacy.ts` | `tests/privacy-routing.test.ts`, `tests/max-privacy.test.ts` |
| Fail-closed Remote Config policy | `frontend/src/policy.ts`, `remoteConfig.ts` | `tests/policy.test.ts` |
| Export safety review and service-worker approval | `frontend/src/projectSafety.ts`, `studio.ts` | `tests/project-safety.test.ts` |
| Signed agent receipts (ES256), replay guard | `frontend/src/receipts.ts` | `tests/receipts.test.ts` |
| Encrypted local vault (AES-256-GCM) | `frontend/src/vault.ts` | `tests/vault.test.ts` |
| Multilingual routing (incl. Malayalam) | `frontend/src/language.ts`, `ai.ts` | `tests/language.test.ts` |
| Browser E2E in CI | `frontend/e2e/run.mjs`, `.github/workflows/ci.yml` | `npm run test:e2e` |

## 1. Privacy routing

`detectSensitive(text)` returns categories (`credential`, `token`,
`payment-card`, `government-id`, `restricted-label`). `route()` uses it to
promote a prompt to `LOCAL_ONLY`; detection can only restrict, never
declassify. An explicit `INTERNAL`, `LOCAL_ONLY` or `TAINTED` label is never
cloud-eligible.

- Credentials: `key: value` / `key = value` assignments, natural-language
  mentions ("my github password is …", "here is our api key …", "use this
  token …") and a stoplist so ordinary sentences ("the password is hashed",
  "build a password manager") are not flagged.
- Tokens and key material: bearer tokens, GitHub/Stripe/AWS/Google/Slack
  prefixes, JWTs, private-key blocks, SSH public keys.
- Payment cards: 13–19 digit runs that pass a Luhn check.
- Identifiers: Aadhaar-shaped 12-digit numbers and PAN-shaped strings.
- The routing trace carries the matched `sensitivity` categories so the user
  can see why a prompt stayed local.

**Limit.** This is pattern matching, not data-loss prevention. Obfuscated,
encoded, translated or paraphrased secrets can pass; a prompt with no match is
not proof that it is safe to send. The server-side boundary remains App Check
enforcement at Firebase AI Logic.

## 2. Fail-closed Remote Config

The client starts closed (`cloudAIEnabled === false`). `evaluateCloudPolicy()`
in `policy.ts` opens cloud AI only when a fetch has been confirmed within the
last 12 hours and `cloud_ai_enabled` is `true`. A failed fetch, an empty
template, an unknown model name or a stale confirmation leaves cloud AI closed,
and Hybrid cannot fall back to the cloud while it is closed.

Recovery is explicit: the workspace shows a policy strip with the reason and a
**Retry policy** button that calls `refreshRemotePolicy()`.

**Operational note.** With the template currently empty, the deployed app will
stay closed until `cloud_ai_enabled=true` is published (see
[REMOTE-CONFIG.md](REMOTE-CONFIG.md)). This is intended: it makes a missing
policy a "no cloud" state instead of an implicit "allow".

## 3. Export safety review

`reviewProject(project)` scans every code file before export:

- **block**: `eval(`, `new Function(`, remote `importScripts(` — the export is
  refused and cannot be approved.
- **warn**: external resources, network calls, remote URLs, service-worker
  registration, `postMessage(…, '*')`, `document.write`, inline event handler
  attributes, iframes/popups, and the presence of `service-worker.js` itself
  (extra rules for workers: dynamic code, remote fetch, cache/clients control).
- **info**: a web app manifest.

Warnings require an explicit approval bound to the exact file content (an FNV
fingerprint of all files). Editing any file invalidates the approval; approvals
live in memory only and do not survive a reload. The Review tab lists the
findings and the approval control; the Export button stays disabled until the
project is approved.

**Limit.** These are heuristics over text; a sufficiently obfuscated payload
can evade them. The preview itself stays sandboxed (`allow-scripts`, CSP with
`connect-src 'none'`), so a service worker cannot install from the preview.

## 4. Signed agent receipts

`createReceipt()` signs the trust evaluation with ECDSA P-256 over the SHA-256
digest of the payload's canonical JSON:

- The payload carries the inputs (agent, operation, risk, human signal, all
  six signals), the score and decision **recomputed** by
  `evaluateAgentTrust()` (callers cannot supply a decision), a UUID, a unique
  nonce and a 10-minute expiry.
- `verifyReceipt()` runs six independent checks: schema, signature, issuer
  (key id vs. public key, and optional out-of-band `trustedPublicKeys`),
  policy consistency (recompute and compare), expiry, and replay
  (`seenNonces` / `ReplayGuard`).
- Tamper detection: editing any signed field fails the signature; re-signing
  an inconsistent payload fails the policy check.
- The Trust Gate UI has Issue / Verify / Tamper & re-verify / Replay attempt
  controls and shows the per-check result.

**Limit.** The demo issuer key is generated in the browser and self-signed:
the signature proves integrity and that the holder of the private key issued
the receipt, not who the issuer is. Supply `trustedPublicKeys` to make issuer
identity meaningful. Web Crypto ECDSA signatures are IEEE P1363 (raw r‖s).

## 5. Encrypted local vault

`encryptVault()` derives an AES-256-GCM key from the passphrase with
PBKDF2-HMAC-SHA-256 (310,000 iterations, random 16-byte salt), encrypts with a
random 96-bit IV, and binds the schema, creation time and expiry as
additional authenticated data. The envelope stores only KDF parameters, IV,
ciphertext, timestamps and the plaintext byte count.

- Wrong passphrase, changed ciphertext/IV or changed metadata → authentication
  fails (`VAULT_AUTH_FAILED`).
- Retention: optional expiry (7/30/90 days) is enforced on decryption
  (`VAULT_EXPIRED`).
- Payload limit 512 KB; minimum passphrase length 8.
- The workspace vault panel encrypts the saved projects and restores them.

**Limit.** Protects data at rest in localStorage against someone without the
passphrase. It does not protect against script running in the page while
unlocked, and a weak passphrase can be brute-forced offline. The passphrase is
never stored.

## 6. Multilingual routing

`routeLanguage()` detects the script of a prompt (Latin, Devanagari,
Malayalam, Tamil, Telugu, Kannada, Bengali, Gujarati, Gurmukhi, Odia, Arabic)
by counting letters, assigns the dominant script's language, declares that
language (plus English) to the on-device model, and appends an instruction to
answer in that language while keeping code and identifiers in English. The
detected tag is recorded in the routing trace.

**Limit.** Script detection identifies the writing system; it cannot tell
Hindi from Marathi in Devanagari, or Assamese from Bengali. On-device model
support for each language has not been verified.

## 7. Browser E2E in CI

The `e2e` job builds the app and runs `frontend/e2e/run.mjs` in headless
Chrome (puppeteer-core, `CHROME_PATH=/usr/bin/google-chrome`). Six checks:

1. service worker activates and precaches a versioned shell cache;
2. cloud policy starts closed without a confirmed Remote Config fetch;
3. a credential prompt with cloud consent sends no request to a cloud AI host;
4. a cold reload of `/studio` works offline;
5. a new build id shows the update banner and swaps the cache;
6. the manifest is linked and parses.

Check 3 proves that no request left the browser in this build (no Firebase
config, fail-closed policy). The routing decision itself is unit-tested; the
E2E does not call a live AI model.
