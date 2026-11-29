# XFree Studio repository audit

**Snapshot:** 2026-11-29
**Source:** current `main` includes app fixes through PR #20; PR #21 contains provider-error messaging and refreshed evidence documentation.
**Hosting:** Firebase CLI reports the current live channel includes the PR #20 model update. The release/version identifiers and exact release time were not captured. The public `/studio/` route loads the updated UI.

## Verified in this checkout

- PRs #9–#15 are merged into `main`; the current head is `8005197`.
- GitHub Actions Verify and Security checks passed on the current head after PR #15.
- Frontend `npm ci && npm run build` passed on 2026-11-29 after the SEO copy refresh; the build prerendered the homepage, 19 content pages, and the Studio entry.
- `npm test` passed 9/9 Firestore Emulator rules tests locally.
- Firestore Emulator rules suite passed 9/9 tests, including owner-only Trust Gate history and denied edits.
- A production frontend build passed from `main` with the Firebase web config and App Check site key; it prerendered 20 content pages plus Studio and generated sitemap, robots, and LLM index files. Vite reported a non-blocking Firebase SDK chunk above 500 kB.
- Firebase Hosting live channel is `https://xfree-studio.web.app`; the current build, including PR #19 and PR #20, was deployed from the authorized production configuration.
- After deployment, `/`, `/studio/`, `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/privacy/`, and `/firebase-ai/` each returned HTTP 200; the homepage canonical URL was present.
- The public GitHub repository shows Apache-2.0 and has a project description, homepage, and Firebase/Gemini topics.
- Rust formatting, Clippy with warnings denied, and workspace tests passed.
- The build brief flow uses a privacy router. Hybrid always prefers on-device, and cloud requests require fresh prompt-level consent. Consent resets after each request across the assistant, workspace, and Workflow Lab. Queued Workflow Lab prompts require a manual retry and fresh consent after reconnect.
- The UI reports a waiting state after 20 seconds without starting a duplicate inference request. A separate App Check diagnostic reports token available, failed, timed out, or not configured; it never displays or logs a token and does not test AI/model access.
- The Know Your Agent demo uses deterministic supplied signals. It is not a live identity or banking integration.

## Not independently verified in this audit

- A successful on-device Gemini Nano response or real Hybrid fallback. The deployed Cloud-only route succeeded with `gemini-3.5-flash-lite`: generated text, SDK source `in_cloud`, and 2,936 ms latency. Earlier `gemini-3.8-flash` requests failed with `DEADLINE_EXCEEDED` at about 2.97 minutes; those failures motivated the model switch.
- The consent-off browser Network panel check. The app's privacy router and checkbox state were inspected, but the request-level network capture remains outstanding.
- A screen recording of the app functioning with an observed inference source.
- Public video recording and Devpost submission.
- Search ranking or any external award result.

Firebase Console currently shows the project on the Spark no-cost plan. AI Logic monitoring and App Check console settings were inspected on 2026-11-29. The Firebase AI Logic App Check panel showed enforcement enabled with replay protection off; aggregate App Check metrics showed verified requests and no unverified traffic in the displayed interval. These aggregate metrics do not isolate the latest pending inference request.

## Review priorities

1. Run the consent-off network inspection and remaining smoke matrix in [the implementation plan](docs/IMPLEMENTATION-BUILD-PLAN.md).
2. Demonstrate a successful Gemini Nano response on supported desktop Chrome before claiming local/offline behavior; show Hybrid fallback only if observed.
3. Record and review the real under-three-minute demo, then complete Devpost with claims supported by observable evidence before the official deadline.

## Known code boundaries

- Gemini generates a written project brief; local templates generate starter files.
- AI requests may fail because of browser support, provider capacity, App Check, networking, or quota.
- Local inference requires supported desktop Chrome and a downloaded on-device model; verify current requirements in [Firebase's hybrid web guide](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started).
- The separate Rust API remains unauthenticated and is not used by Firebase AI Logic.
- SEO prerendering improves crawlability and metadata; it does not ensure rankings.
