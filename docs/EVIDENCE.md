# Runtime evidence matrix

**Updated:** 2026-11-29 (Asia/Kolkata)  
**Privacy:** This file intentionally stores no prompts, inference tokens, auth tokens, or request IDs.

## Inference and privacy checks

| Check | Date / build | Device, browser, network | Local model | Mode / consent | App Check | SDK source / elapsed | Outcome |
|---|---|---|---|---|---|---|---|
| Cloud-only request | 2026-11-29; commit `625a68a`; Hosting version `9e9c00bc47caab4d` | Mac desktop, ChatGPT in-app browser (exact engine version not exposed), online | Not relevant | Cloud / consent enabled for this prompt | AI Logic request completed; separate token diagnostic was verified earlier and did not display the token | `in_cloud` / 2,990 ms | **Freshly verified on the final deployed release:** generated text returned with the SDK source. Prompt text was not saved. |
| Cloud-only without consent | 2026-11-29; commit `0d9266d`; same deployed build | Same browser session; Network panel not captured | Not relevant | Cloud / consent off | No model request should be initiated by the UI | No source / no elapsed time | **UI refusal verified:** the app displayed “Cloud needs your consent for this prompt. No model request was sent.” The Network panel was not captured, so the no-request network claim remains unverified. Unit tests also cover the consent guard. |
| Device-only without consent | Not run on final build | Mac; browser version and network details not recorded | Not prepared/ready | Device / consent off | Not tested for this request | No source / no elapsed time | **Unverified.** Must fail closed without a local model and must not use cloud. |
| Hybrid without consent | Not run on final build | Mac; browser version and network details not recorded | Not prepared/ready | Hybrid / consent off | Not tested for this request | No source / no elapsed time | **Unverified.** Hybrid is coded to prefer device; no cloud fallback may occur without consent. |
| Hybrid with consent, no local model | Not run | Not recorded | Not ready | Hybrid / consent on | Not recorded | No source / no elapsed time | **Unverified.** Do not claim cloud fallback until a completed response reports `in_cloud`. |
| Sensitive-pattern prompt with consent | Unit-tested routing only; no browser Network capture | No browser session recorded | N/A | Cloud selected / consent on; router forces device-only | Not tested for this request | No source / no elapsed time | **Network behavior unverified.** Unit test uses a synthetic password-pattern string; no real sensitive data was used. |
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
| Patch whitespace | Passed; `git diff --check` |

## Deployment record

- Project: Firebase Hosting site `xfree-studio.web.app`.
- Hosting release before Firestore hardening: version `bfe5184c2098a90f`, released 2026-11-29 18:01 IST from `main` commit `0d9266d` (PR #23). The App Check token diagnostic was observed on this deployment.
- Prior Hosting version was `3314cc9b25933e01`, containing PR #21 app code; its earlier inference trace is superseded by the fresh check above.
- Current Hosting release: version `9e9c00bc47caab4d`, released 2026-11-29 18:11:10 IST from app commit `625a68a` (PR #24). Firestore rules were released successfully in the same deployment. CI and the local production build passed; a fresh Cloud-only request on this exact final release returned `in_cloud` in 2,990 ms.
- Firebase billing was previously confirmed on Spark. This pass did not modify billing.

## What is needed for a complete evidence set

1. On the final deployed build, capture one consent-off Cloud attempt with the DevTools Network panel filtered to Firebase AI Logic and confirm that no model request starts.
2. Complete one consented Cloud-only request. Record only metadata and the returned source, never the prompt or token.
3. Test Device-only and Hybrid separately on a suitable Chrome desktop. Confirm local-model readiness before the request and record the SDK-reported source. If the model cannot be prepared, leave both paths unverified.
4. Disable the browser network and test local workspace creation, edit, preview, and export. Record only the steps that succeed. Do not describe AI as offline unless an AI response actually completes offline with `on_device`.
