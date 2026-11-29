# XFree Studio repository audit

**Snapshot:** 2026-11-29
**Source:** `main` app code at `8005197`, with app fixes in PR #15 and readiness documentation updated through PR #17.
**Hosting:** Firebase CLI reports the live channel was released 2026-11-29 at 16:40:05 project-local time, after the consent and diagnostic changes were deployed. The release/version identifiers were not captured. The public `/studio/` route loads the updated UI.

## Verified in this checkout

- PRs #9–#15 are merged into `main`; the current head is `8005197`.
- GitHub Actions Verify and Security checks passed on the current head after PR #15.
- Frontend `npm ci && npm run build` passed on 2026-11-29 after the SEO copy refresh; the build prerendered the homepage, 19 content pages, and the Studio entry.
- `npm test` passed 9/9 Firestore Emulator rules tests locally.
- Firestore Emulator rules suite passed 9/9 tests, including owner-only Trust Gate history and denied edits.
- A production frontend build passed from `main` with the Firebase web config and App Check site key; it prerendered 20 content pages plus Studio and generated sitemap, robots, and LLM index files. Vite reported a non-blocking Firebase SDK chunk above 500 kB.
- Firebase Hosting live channel is `https://xfree-studio.web.app`; the latest release time is 2026-11-29 16:40:05 project-local time. The updated build was deployed from the authorized production configuration after PR #15.
- After deployment, `/`, `/studio/`, `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/privacy/`, and `/firebase-ai/` each returned HTTP 200; the homepage canonical URL was present.
- The public GitHub repository shows Apache-2.0 and has a project description, homepage, and Firebase/Gemini topics.
- Rust formatting, Clippy with warnings denied, and workspace tests passed.
- The build brief flow uses a privacy router. Hybrid always prefers on-device, and cloud requests require fresh prompt-level consent. Consent resets after each request across the assistant, workspace, and Workflow Lab. Queued Workflow Lab prompts require a manual retry and fresh consent after reconnect.
- The UI reports a waiting state after 20 seconds without starting a duplicate inference request. A separate App Check diagnostic reports token available, failed, timed out, or not configured; it never displays or logs a token and does not test AI/model access.
- The Know Your Agent demo uses deterministic supplied signals. It is not a live identity or banking integration.

## Not independently verified in this audit

- A successful inference from the latest deployed build, a successful on-device response, or a real Hybrid fallback. Firebase Console currently shows four `gemini-3.8-flash` traces in its last-24-hour view: two successful and two failed, with a 50% success rate and 4.22-minute p95 latency. The successful traces predate the latest Hosting release, so they do not verify the current deployment. The latest visible failure is `DEADLINE_EXCEEDED` at about 2.97 minutes.
- The latest deployed Hybrid request has an App Check token available, and its UI trace shows `PREFER_ON_DEVICE` with prompt-level consent enabled. That proves the client obtained a standard App Check token and selected the Hybrid route; it does not prove AI Logic accepted the token or establish the failing stage. The request has not returned a source badge. The browser Network panel was not captured.
- A screen recording of the app functioning with an observed inference source.
- Public video recording and Devpost submission.
- Search ranking or any external award result.

Firebase Console currently shows the project on the Spark no-cost plan. AI Logic monitoring and App Check console settings were inspected on 2026-11-29. The Firebase AI Logic App Check panel showed enforcement enabled with replay protection off; aggregate App Check metrics showed verified requests and no unverified traffic in the displayed interval. These aggregate metrics do not isolate the latest pending inference request.

## Review priorities

1. Diagnose the deployed request from the browser Network panel and inspect the Firebase AI Logic trace details; the current evidence points to a provider timeout but does not establish the underlying cause.
2. Run the consent-off network inspection and remaining smoke matrix in [the implementation plan](docs/IMPLEMENTATION-BUILD-PLAN.md).
3. Demonstrate a successful response and visible inference source on the current deployed build, including a true on-device result if claiming hybrid/offline behavior.
4. Record and review the real under-three-minute demo, then complete Devpost with claims supported by observable evidence before the official deadline.

## Known code boundaries

- Gemini generates a written project brief; local templates generate starter files.
- AI requests may fail because of browser support, provider capacity, App Check, networking, or quota.
- Local inference requires supported desktop Chrome and a downloaded on-device model; verify current requirements in [Firebase's hybrid web guide](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started).
- The separate Rust API remains unauthenticated and is not used by Firebase AI Logic.
- SEO prerendering improves crawlability and metadata; it does not ensure rankings.
