# Runtime evidence matrix

**Updated:** 2026-12-01 (Asia/Kolkata)
**Privacy:** This file intentionally stores no prompts, inference tokens, auth tokens, or request IDs.

## Inference and privacy checks

| Check | Date / build | Device, browser, network | Local model | Mode / consent | App Check | SDK source / elapsed | Outcome |
|---|---|---|---|---|---|---|---|
| Recorded Cloud-only request | 2026-12-01; deployed source `668800d`; Hosting release ID unavailable | Mac desktop, Brave browser; online | Not relevant | Cloud / consent enabled for this prompt | AI request completed; no App Check error observed | `gemini-3.5-flash-lite`; `in_cloud` / 3,353 ms | **Verified and screen-recorded.** Live response badge and status panel observed in the [public demo](https://youtu.be/tjGrozFcwf4). Prompt text and request identifiers were not saved. |
| Cloud-only request | 2026-12-01; deployed source `668800d`; Hosting release ID unavailable | Mac desktop, Brave browser; online | Not relevant | Cloud / consent enabled for this prompt | App Check diagnostic showed token available; AI request completed | `gemini-3.5-flash-lite`; `in_cloud` / 3,138 ms | **Verified on current deployed source `668800d`.** Live response, source badge, and status panel observed. Prompt text and request identifiers were not saved. |
| Cloud-only request | 2026-11-30; deployed source `668800d`; Hosting release ID unavailable | Mac desktop, Brave browser with DevTools, online | Not relevant | Cloud / consent enabled for this prompt | Request completed through configured AI path | `gemini-3.5-flash-lite`; `in_cloud` / 3,588 ms | **Verified on current deployed source `668800d`.** Successful response and source badge observed; prompt text was not saved. |
| Hybrid with consent, Nano unavailable | 2026-11-30; current deployed source `668800d`; Hosting release ID unavailable | Same browser; online | Unavailable in this browser | Hybrid / consent enabled for this prompt | Request completed through configured AI path | `gemini-3.5-flash-lite`; `PREFER_ON_DEVICE` → `in_cloud` / 3,130 ms | **Verified cloud fallback on current deployed source `668800d`.** The SDK reported `in_cloud`; this does not verify successful on-device inference. |
| Cloud without consent | 2026-11-30; deployed source `c08c904` | Same browser; Network filter `firebasevertexai` | Not relevant | Cloud / consent off | Request refused before model call | No source / no elapsed time | **Verified:** UI refused the request and the filtered Network panel showed zero matching requests. |
| Device without consent | 2026-11-30; deployed source `c08c904` | Same browser; Network filter `firebasevertexai` | Unavailable | Device / consent off | Failed closed before cloud call | `ONLY_ON_DEVICE`; no source | **Verified by trace:** `ONLY_ON_DEVICE`; no source and no cloud fallback. A Network capture was not made for this mode. |
| Hybrid without consent | 2026-11-30; deployed source `c08c904` | Same browser; Network filter `firebasevertexai` | Unavailable | Hybrid / consent off | Failed closed before cloud fallback | `ONLY_ON_DEVICE`; no source | **Verified by trace:** `ONLY_ON_DEVICE`; no source and no cloud fallback. A Network capture was not made for this mode. |
| Restricted prompt (`password: x`) | 2026-11-30; deployed source `c08c904` | Same browser; Network filter `firebasevertexai` | Unavailable | Cloud selected / consent enabled; privacy router selected device-only | Failed closed because local model unavailable | `ONLY_ON_DEVICE`; no source | **Verified:** UI reported private execution failed closed and the filtered Network panel showed zero matching requests. Synthetic marker only; no real credential used. |
| Workspace during an in-session disconnect | 2026-11-30; deployed app; network disabled after page load | Mac desktop; DevTools Offline, page already loaded | N/A | Local template workspace; no model call | N/A | N/A | **Partial:** generated a local template, edited its HTML, rendered preview, and exported JSON while offline. Cold offline reload failed with `ERR_INTERNET_DISCONNECTED`; shell is not cached. |
| On-device Gemini Nano response | Not run | Mac; exact Chrome version not recorded | Not prepared/ready | Device | Not reached | No source / no elapsed time | **Unverified.** No successful on-device response has been observed. |
| App Check diagnostic | 2026-11-29; commit `0d9266d`; Hosting version `bfe5184c2098a90f` | Same browser session; online | N/A | “Check App Check”; no prompt submitted | UI reported “App Check token is available”; token was not displayed | N/A | **Token availability verified before final release.** This does not independently prove model access; subsequent AI calls completed through the protected path. |

## Local verification

| Check | Result |
|---|---|
| ESLint | Passed; `npm run lint` |
| Unit tests | Passed 4/4; `npm run test:unit` |
| Firestore Emulator | Passed 11/11 rules tests; `npm test` |
| Production build | Passed; 20 SEO content pages plus Studio, sitemap, robots, and LLM index. Vite reports a non-blocking Firebase bundle-size warning. |
| Latest production build | Passed on deployed source `c08c904`; 20 SEO content pages plus Studio, sitemap, robots, and LLM index. Vite reports a non-blocking Firebase bundle-size warning. |
| Updated copy build | Passed on local working tree; merged as `668800d` and deployed to Hosting on 2026-11-30. TypeScript check, Vite build, and prerender completed. Vite reports a non-blocking Firebase bundle-size warning. |
| Lint and unit tests | Passed after adding the AI preview CSP test; `npm run lint`; `npm run test:unit` (5/5). |
| Patch whitespace | Passed; `git diff --check` |

## Deployment record

- Project: Firebase Hosting site `xfree-studio.web.app`.
- Hosting release before Firestore hardening: version `bfe5184c2098a90f`, released 2026-11-29 18:01 IST from `main` commit `0d9266d` (PR #23). The App Check token diagnostic was observed on this deployment.
- Prior Hosting version was `3314cc9b25933e01`, containing PR #21 app code; its earlier inference trace is superseded by the fresh check above.
- Hosting release: version `9e9c00bc47caab4d`, released 2026-11-29 18:11:10 IST from app commit `625a68a`. Firestore rules were released successfully in the same deployment. CI and the local production build passed; Cloud-only returned `in_cloud` in 2,990 ms, and a later consented Hybrid request returned `in_cloud` in 3,870 ms on the same release.
- Hosting deployment on 2026-11-30 from source commit `c08c904` completed successfully. The live `/studio/` build was used for the Hybrid, consent-off, restricted-prompt, and in-session offline checks documented above.
- Hosting deployment on 2026-11-30 from merged `main` commit `668800d` completed successfully, updating only copy and disclosures. The live `/studio/` app was reloaded and confirmed to show the corrected “keeps data local” prompt suggestion and consent-specific footer. Fresh consented Cloud and Hybrid requests returned `in_cloud` in 3,588 ms and 3,130 ms, respectively, with the source badge and status panel. The Network-panel consent-off and restricted-prompt checks remain attributed to `c08c904`; PR #34 changed user-facing copy only, not the AI routing code. Firebase CLI confirmed the Hosting site, but the Hosting release identifier could not be read because the Firebase Hosting API is disabled; the API was not enabled solely to retrieve it.
- The Remote Config backend template was empty at inspection. A three-parameter proposal is prepared at `firebase-remoteconfig-proposal.json` in the local working directory, but was not published. Publishing replaces the full template; review it before applying.
- Firebase billing was previously confirmed on Spark. This pass did not modify billing.

## What is needed for a complete evidence set

1. On supported Chrome desktop, prepare Gemini Nano and test Device mode; record a successful SDK source if available. Until then, keep the on-device path marked Unverified.
2. Record a real demo from the deployed build, preserving the distinction between a loaded-page network drop and a cold offline reload. Do not describe AI as offline unless an AI response actually completes offline with `on_device`.
