# Runtime evidence matrix

**Updated:** 2026-11-30 (Asia/Kolkata)
**Privacy:** This file intentionally stores no prompts, inference tokens, auth tokens, or request IDs.

## Inference and privacy checks

| Check | Date / build | Device, browser, network | Local model | Mode / consent | App Check | SDK source / elapsed | Outcome |
|---|---|---|---|---|---|---|---|
| Cloud-only request | 2026-11-29; commit `625a68a`; Hosting version `9e9c00bc47caab4d` | Mac desktop, ChatGPT in-app browser (exact engine version not exposed), online | Not relevant | Cloud / consent enabled for this prompt | AI Logic request completed; separate token diagnostic was verified earlier and did not display the token | `in_cloud` / 2,990 ms | **Freshly verified on the final deployed release:** generated text returned with the SDK source. Prompt text was not saved. |
| Cloud-only without consent | 2026-11-29; deployed source commit `625a68a`; Hosting version `9e9c00bc47caab4d` | Mac desktop, ChatGPT in-app browser; Network panel unavailable | Not relevant | Cloud / consent off | Not independently inspected | No source / no elapsed time | **UI refusal verified:** displayed “Cloud needs your consent for this prompt. No model request was sent.” This is UI evidence only; the no-request network result remains unverified. |
| Device-only without consent | 2026-11-29; deployed source commit `625a68a`; Hosting version `9e9c00bc47caab4d` | Same browser; Network panel unavailable | Not prepared/ready | Device / consent off | Not independently inspected | `ONLY_ON_DEVICE`; no source | **Failed closed in UI:** Gemini Nano was unavailable and the app displayed that no cloud fallback occurred. Packet-level no-request proof remains unverified. |
| Hybrid without consent | 2026-11-29; deployed source commit `625a68a`; Hosting version `9e9c00bc47caab4d` | Same browser; Network panel unavailable | Not prepared/ready | Hybrid / consent off | Not independently inspected | `ONLY_ON_DEVICE`; no source | **Failed closed in UI:** Gemini Nano was unavailable and the app displayed that no cloud fallback occurred. Packet-level no-request proof remains unverified. |
| Hybrid with consent, no local model | 2026-11-29; deployed source commit `625a68a`; Hosting version `9e9c00bc47caab4d` | Same browser; online; exact engine version not exposed | Not ready; UI recommends preparing Gemini Nano in Chrome desktop 139+ | Hybrid / consent enabled for this prompt | AI Logic request completed | `PREFER_ON_DEVICE` → `in_cloud` / 3,870 ms | **Verified cloud result:** generated text returned with the SDK source and cloud badge. This demonstrates cloud completion for this Hybrid request in a browser where Nano was unavailable; it does not verify a successful on-device response. Prompt text was not saved. |
| Sensitive-pattern prompt with consent | 2026-11-29; deployed source commit `625a68a`; Hosting version `9e9c00bc47caab4d` | Same browser; Network panel unavailable | Not ready | Cloud selected / checkbox enabled after entering synthetic marker; privacy router forced device-only | Not independently inspected | `ONLY_ON_DEVICE`; no source | **UI guard verified:** trace showed `cloudAllowed: false`; app failed closed because Nano was unavailable. The checkbox reset after submission. No real credential was used. Absence of a cloud request remains unverified without Network capture. |
| Local workspace edit, preview, export | 2026-11-29; same deployed build | Mac desktop, ChatGPT in-app browser, online | N/A | Local template workspace; no model call | N/A | N/A | **Verified online:** created a template, edited its HTML, rendered the edited preview, and exported the project JSON. Offline operation remains unverified. |
| App Check diagnostic | 2026-11-29; commit `0d9266d`; Hosting version `bfe5184c2098a90f` | Same browser session; online | N/A | “Check App Check”; no prompt submitted | UI reported “App Check token is available”; token was not displayed | N/A | **Token availability verified before final release.** The app correctly explains that this does not verify Firebase AI Logic or model access. The final release's successful AI request also completed through the configured protected AI path. |
| On-device Gemini Nano | Not run | Mac; exact Chrome version not recorded | Not ready; the available disk space is below the reported model-download requirement | Device | Not reached | No source / no elapsed time | **Unverified.** No successful on-device response has been observed. |

## Local verification

| Check | Result |
|---|---|
| ESLint | Passed; `npm run lint` |
| Unit tests | Passed 4/4; `npm run test:unit` |
| Firestore Emulator | Passed 11/11 rules tests; `npm test` |
| Production build | Passed; 20 SEO content pages plus Studio, sitemap, robots, and LLM index. Vite reports a non-blocking Firebase bundle-size warning. |
| Latest production build | Passed on source `c08c904`; 20 SEO content pages plus Studio, sitemap, robots, and LLM index. Vite reports a non-blocking Firebase bundle-size warning. |
| Lint and unit tests | Passed after adding the AI preview CSP test; `npm run lint`; `npm run test:unit` (5/5). |
| Patch whitespace | Passed; `git diff --check` |

## Deployment record

- Project: Firebase Hosting site `xfree-studio.web.app`.
- Hosting release before Firestore hardening: version `bfe5184c2098a90f`, released 2026-11-29 18:01 IST from `main` commit `0d9266d` (PR #23). The App Check token diagnostic was observed on this deployment.
- Prior Hosting version was `3314cc9b25933e01`, containing PR #21 app code; its earlier inference trace is superseded by the fresh check above.
- Hosting release: version `9e9c00bc47caab4d`, released 2026-11-29 18:11:10 IST from app commit `625a68a`. Firestore rules were released successfully in the same deployment. CI and the local production build passed; Cloud-only returned `in_cloud` in 2,990 ms, and a later consented Hybrid request returned `in_cloud` in 3,870 ms on the same release.
- Hosting deployment on 2026-11-30 from `main` source commit `c08c904` completed successfully. A fresh live `/studio/` load confirmed the refreshed XFree command HUD, mode selector, consent disclosure, and inference-status panel; fetched JavaScript matched the deployed build artifact. No AI inference was sent during deployment verification; previous AI response evidence does not apply to this build.
- The Remote Config backend template was empty at inspection. A three-parameter proposal is prepared at `firebase-remoteconfig-proposal.json` in the local working directory, but was not published. Publishing replaces the full template; review it before applying.
- Firebase billing was previously confirmed on Spark. This pass did not modify billing.

## What is needed for a complete evidence set

1. Use a browser with DevTools Network access and filter Firebase AI Logic. Repeat consent-off Cloud/Device/Hybrid and the restricted-prompt check; record whether any request is emitted.
2. On supported Chrome desktop, prepare Nano and test Device mode; record a successful SDK source if available. The present Hybrid result already proves this request completed in cloud (`in_cloud`), but does not show an on-device run.
3. Disable the browser network and test local workspace creation, edit, preview, and export. Record only the steps that succeed. Do not describe AI as offline unless an AI response actually completes offline with `on_device`.
