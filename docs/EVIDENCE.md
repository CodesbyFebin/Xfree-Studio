# Runtime evidence matrix

**Updated:** 2026-11-29 (Asia/Kolkata)  
**Privacy:** This file intentionally stores no prompts, inference tokens, auth tokens, or request IDs.

## Inference and privacy checks

| Check | Date / build | Device, browser, network | Local model | Mode / consent | App Check | SDK source / elapsed | Outcome |
|---|---|---|---|---|---|---|---|
| Cloud-only request | Prior response evidence is visible in the live app tab; inference timestamp and exact browser version were not captured | Desktop browser session; exact browser version and network details not recorded | Not relevant | Cloud / prior request had consent enabled | Request completed through protected Firebase AI Logic; no token was shown or saved | `in_cloud` / 2,936 ms | **Verified once in the existing session**: generated text and source are visible. It is not a fresh request from this pass. Reconfirm on final deployment. |
| Cloud-only without consent | Current source has UI preflight and pure consent guard; not yet captured in a browser | Browser Network panel not captured | Not relevant | Cloud / consent off | No request should be initiated by the UI | No source / no elapsed time | **Not browser-verified.** Unit test confirms the consent guard throws; capture Network panel on final Hosting build. |
| Device-only without consent | Not run on final build | Mac; browser version and network details not recorded | Not prepared/ready | Device / consent off | Not tested for this request | No source / no elapsed time | **Unverified.** Must fail closed without a local model and must not use cloud. |
| Hybrid without consent | Not run on final build | Mac; browser version and network details not recorded | Not prepared/ready | Hybrid / consent off | Not tested for this request | No source / no elapsed time | **Unverified.** Hybrid is coded to prefer device; no cloud fallback may occur without consent. |
| Hybrid with consent, no local model | Not run | Not recorded | Not ready | Hybrid / consent on | Not recorded | No source / no elapsed time | **Unverified.** Do not claim cloud fallback until a completed response reports `in_cloud`. |
| Sensitive-pattern prompt with consent | Unit-tested routing only; no browser Network capture | No browser session recorded | N/A | Cloud selected / consent on; router forces device-only | Not tested for this request | No source / no elapsed time | **Network behavior unverified.** Unit test uses a synthetic password-pattern string; no real sensitive data was used. |
| Offline workspace edit, preview, export | Not run with browser network disabled | No offline browser session recorded | N/A | Workspace, not AI | N/A | N/A | **Unverified.** Do not claim offline operation until tested in the deployed app with network disabled. AI is not claimed to work offline. |
| On-device Gemini Nano | Not run | Mac; exact Chrome version not recorded | Not ready; the available disk space is below the reported model-download requirement | Device | Not reached | No source / no elapsed time | **Unverified.** No successful on-device response has been observed. |

## Local verification

| Check | Result |
|---|---|
| ESLint | Passed; `npm run lint` |
| Unit tests | Passed 4/4; `npm run test:unit` |
| Firestore Emulator | Passed 9/9 existing rules tests; `npm test` |
| Production build | Passed; 20 SEO content pages plus Studio, sitemap, robots, and LLM index. Vite reports a non-blocking Firebase bundle-size warning. |
| Patch whitespace | Passed; `git diff --check` |

## Deployment record

- Project: Firebase Hosting site `xfree-studio.web.app`.
- Current pre-task-1 live Hosting release: version `3314cc9b25933e01`, finalized 2026-11-29 17:40:20 IST; it contains the PR #21 app code at merge commit `6b5d40b25417d85cef01a6fbb35842298cb28533`. PR #22 was documentation-only and merged two minutes later. The existing live app tab shows a prior completed Cloud trace on this version, but the inference timestamp was not captured.
- Current local work has not been deployed. After deployment, record the immutable commit hash and Hosting release/version identifier here before describing the final build as verified.
- Firebase billing was previously confirmed on Spark. This pass did not modify billing.

## What is needed for a complete evidence set

1. On the final deployed build, capture one consent-off Cloud attempt with the DevTools Network panel filtered to Firebase AI Logic and confirm that no model request starts.
2. Complete one consented Cloud-only request. Record only metadata and the returned source, never the prompt or token.
3. Test Device-only and Hybrid separately on a suitable Chrome desktop. Confirm local-model readiness before the request and record the SDK-reported source. If the model cannot be prepared, leave both paths unverified.
4. Disable the browser network and test local workspace creation, edit, preview, and export. Record only the steps that succeed. Do not describe AI as offline unless an AI response actually completes offline with `on_device`.
