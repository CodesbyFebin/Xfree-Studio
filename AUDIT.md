# XFree Studio repository audit

**Snapshot:** 2026-11-29
**Source:** `main` app code at `8005197`, with PRs #9–#15 merged and PR #16 updating submission documentation.
**Hosting:** release `1795905461265000`, version `6fe7ed11073355a1`, deployed 2026-11-28 22:37 UTC from source commit `16a7a2d`. This live release does not yet include the consent and diagnostic changes merged in PR #15.

## Verified in this checkout

- PRs #9–#15 are merged into `main`; the current head is `8005197`.
- GitHub Actions Verify and Security checks passed on the current head after PR #15.
- Frontend `npm ci && npm run build` passed on 2026-11-29 after the SEO copy refresh; the build prerendered the homepage, 19 content pages, and the Studio entry.
- `npm test` passed 9/9 Firestore Emulator rules tests locally.
- Firestore Emulator rules suite passed 9/9 tests, including owner-only Trust Gate history and denied edits.
- A production frontend build passed from `main` with the Firebase web config and App Check site key; it prerendered 20 content pages plus Studio and generated sitemap, robots, and LLM index files. Vite reported a non-blocking Firebase SDK chunk above 500 kB.
- Firebase Hosting release `1795905461265000` is live at `https://xfree-studio.web.app`; its Hosting version is `6fe7ed11073355a1` (35 files, 1,902,976 bytes).
- After deployment, `/`, `/studio/`, `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/privacy/`, and `/firebase-ai/` each returned HTTP 200; the homepage canonical URL was present.
- The public GitHub repository shows Apache-2.0 and has a project description, homepage, and Firebase/Gemini topics.
- Rust formatting, Clippy with warnings denied, and workspace tests passed.
- The build brief flow uses a privacy router. Hybrid always prefers on-device, and cloud requests require fresh prompt-level consent. Consent resets after each request across the assistant, workspace, and Workflow Lab. Queued Workflow Lab prompts require a manual retry and fresh consent after reconnect.
- The UI reports a waiting state after 20 seconds without starting a duplicate inference request. A separate App Check diagnostic reports token available, failed, timed out, or not configured; it never displays or logs a token and does not test AI/model access.
- The Know Your Agent demo uses deterministic supplied signals. It is not a live identity or banking integration.

## Not independently verified in this audit

- Current Firebase Console configuration, AI Logic provider/model availability, App Check enforcement, Auth providers, quotas, and billing plan.
- A successful real on-device response, successful cloud response, or real Hybrid fallback. On 2026-11-29, a fresh Hybrid request against the hosted app had consent enabled and a `PREFER_ON_DEVICE` trace, but remained pending for over a minute. It produced no response, source badge, or browser console error. The Network panel was not captured, so the failing stage is still unknown.
- A screen recording of the app functioning with an observed inference source.
- Public video recording and Devpost submission.
- Search ranking or any external award result.

Project-owner notes in chat report that Firebase services and Hosting were configured earlier, while later Gemini requests encountered capacity and free-tier quota errors. Treat that history as context, not a new runtime verification.

## Review priorities

1. Deploy the current `main` build after restoring the authorized production Firebase web configuration and App Check site key; the checkout used for this verification had no `.env.local` or production build config.
2. Diagnose the pending Firebase AI Logic request from the browser Network panel; verify App Check and model availability in the Firebase Console.
3. Run the 12-row manual smoke matrix and consent-off network inspection in [the implementation plan](docs/IMPLEMENTATION-BUILD-PLAN.md).
4. Demonstrate at least one successful inference source from a supported browser/device and record the real demo.
5. Finish Devpost with claims supported by observable evidence before the official deadline.

## Known code boundaries

- Gemini generates a written project brief; local templates generate starter files.
- AI requests may fail because of browser support, provider capacity, App Check, networking, or quota.
- Local inference requires supported desktop Chrome and a downloaded on-device model; verify current requirements in [Firebase's hybrid web guide](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started).
- The separate Rust API remains unauthenticated and is not used by Firebase AI Logic.
- SEO prerendering improves crawlability and metadata; it does not ensure rankings.
