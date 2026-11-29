# Xfree Studio repository audit

**Checked:** 2026-11-29 (Asia/Kolkata)
**Current source head:** `main` at `0d9266d` after PR #23.
**Current Hosting version:** `bfe5184c2098a90f`, released 2026-11-29 18:01 IST from `0d9266d`.

## Implemented in the source

- Firebase AI Logic is called at runtime from `frontend/src/ai.ts` with `getAI`, `getGenerativeModel`, and `generateContent`.
- The Cloud model is `gemini-3.5-flash-lite`. AI Logic initializes only when Firebase web configuration and App Check are available.
- Hybrid maps to `PREFER_ON_DEVICE`; Device maps to `ONLY_ON_DEVICE`; Cloud maps to `ONLY_IN_CLOUD`.
- Each request starts with cloud consent off. Cloud-only mode refuses without consent. Hybrid can use cloud only after consent; sensitive-pattern prompts route to device-only. The result badge is set only after a successful response with a recognized SDK inference source.
- A pending request displays a still-waiting status after 20 seconds. The UI prevents a second send while one request is running; it does not retry automatically.
- Error categories provide short messages for unsupported models, App Check, permissions, quota, network, provider busy, timeouts, and unknown failures.
- The Firebase AI client has a Check App Check diagnostic that reports status without displaying a token.
- Firestore rules check owner access, payload fields, safe paths, file count, and each file's UTF-8 byte size; both project owner and creation time are immutable on update. Client validation enforces the same per-file cap.
- The Trust Gate uses deterministic demo inputs. It does not identify a real agent, inspect a live banking session, or authorize transactions.
- `backend/` and `deploy/` are separate experimental code and are unused by the Firebase AI Logic route.

## Verification in this pass

- `npm run lint`: passed after adding ESLint configuration.
- `npm run test:unit`: passed 4/4 tests for Hybrid routing, Cloud consent, sensitive input routing, and error classifications.
- `npm test`: passed 4/4 unit tests and 11/11 Firestore Emulator tests, including signed-out denial, cross-account denial, invalid payloads, UTF-8 byte boundaries, and immutable owner/time.
- `npm run build`: passed; generated the prerendered product pages and sitemap/robots/LLM index. Vite reports a non-blocking Firebase SDK chunk above 500 kB.
- `git diff --check`: passed.
- No Firebase billing setting was changed in this pass. No debug token or service secret was added to the repository.

## Inference and deployment evidence

- **Verified on the deployed `0d9266d` build:** a fresh Cloud-only request with consent completed using `gemini-3.5-flash-lite`. Firebase AI Logic reported `in_cloud`, with a 4,008 ms latency. Hosting version is `bfe5184c2098a90f`.
- The no-consent Cloud refusal and local starter workflow were exercised in the deployed UI. The Network panel was not captured; a no-request network result is not claimed. Local template creation, edit, preview, and JSON export worked while online.
- **Not verified:** a successful on-device Gemini Nano response; Hybrid completion or cloud fallback; the consent-off browser Network panel; and an offline workspace session.
- Earlier requests using `gemini-3.8-flash` timed out in two tests with `DEADLINE_EXCEEDED`. This records the observed failures; it does not diagnose their cause.
- Firebase project was previously confirmed on the Spark plan. This pass has not changed billing.
- No final demo video or Devpost entry has been created or published.

See [the evidence matrix](docs/EVIDENCE.md) for the per-path status and next proof steps.

## Known limits

- A source badge reports what the SDK returned for a successful response; it does not establish answer quality.
- On-device inference depends on compatible desktop Chrome, browser support/settings, and model readiness. It is not proven just by code configuration.
- Firestore/client-size changes are verified locally and await merge and deployment.
- Search metadata can help crawlers understand pages but cannot promise a ranking.
