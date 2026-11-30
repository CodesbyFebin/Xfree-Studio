# Xfree Studio — #BuildHybridAI submission

**Status: submitted on Devpost.** This record reflects the public [project page](https://devpost.com/software/xfree-studio-privacy-explicit-ai-build-briefs) and [demo video](https://youtu.be/tjGrozFcwf4). It describes the Web/Chrome build only and does not claim successful Gemini Nano inference or a mobile release.

## Project details

- **Project:** Xfree Studio — Privacy-Explicit AI Build Brief Workspace
- **Tagline:** Turn an idea into a focused build brief, and see where the model ran.
- **Platform:** Web app in Chrome
- **Country:** India
- **Live demo:** https://xfree-studio.web.app/studio/
- **Source:** https://github.com/CodesbyFebin/Xfree-Studio
- **License:** Apache-2.0

## Description

Independent developers, students, and small teams often have an idea but need help turning it into a practical first step. Xfree Studio turns a short software idea into a structured build brief, then provides a separate local starter workspace for editing, previewing, and exporting project files.

The app uses Firebase AI Logic at runtime: `frontend/src/ai.ts` imports `getAI`, `getGenerativeModel`, and `InferenceMode`, then calls `generateContent` for build-brief requests. App Check is initialized before model creation. The interface offers **Hybrid**, **Device**, and **Cloud**. These map to the SDK modes **Hybrid** (`PREFER_ON_DEVICE`), **Device** (`ONLY_ON_DEVICE`), and **Cloud** (`ONLY_IN_CLOUD`). Cloud-eligible prompts require explicit consent each time. After a successful response, the source badge uses the SDK-reported `inferenceSource`, and the status panel shows client-measured latency. A selected mode alone is never presented as proof of where inference ran.

On the deployed Hosting build from source `668800d`, a consented Cloud request using `gemini-3.5-flash-lite` completed with SDK source `in_cloud` and a displayed latency of **3,353 ms** on Dec 1, 2026 (India time); the live result is shown in the included screen recording. Separate consented Cloud requests completed at 3,138 ms and 3,550 ms, and a separate consented Hybrid request, in a browser without an available Gemini Nano model, also completed as `in_cloud` on the same build. This demonstrates the cloud path and an observed Hybrid-to-cloud result; it does not demonstrate on-device execution.

Privacy checks on the immediately preceding deployment (`c08c904`) showed that Cloud mode without consent was refused before model invocation, with zero matching requests in the DevTools Network panel filtered to `firebasevertexai`. A synthetic restricted prompt (`password: x`) with consent enabled failed closed and also produced zero matching requests. Device and Hybrid with consent off showed `ONLY_ON_DEVICE` in the trace and no cloud fallback, but those two runs did not have separate Network-panel captures. The subsequent `668800d` change was copy-only; AI routing code was unchanged.

The local starter workspace is separate from AI generation. After the page is loaded, its deterministic template creation, editing, preview, and JSON export continued to work during an in-session network interruption. The app shell does not cold-load offline, and this is not offline AI. A successful on-device Gemini Nano response has not been demonstrated. Earlier `gemini-3.8-flash` attempts timed out; the current configured model is `gemini-3.5-flash-lite`, and provider availability and free-tier quotas still apply.

Optional Firebase Authentication and owner-only Firestore project sync are available. Firestore owner and payload rules passed 11 emulator tests. The app calls Remote Config, but the backend template was empty at inspection, so client defaults were active. The Know Your Agent screen is a deterministic concept demo, not a production identity or transaction-authorization service. AI starter generation is a separate feature and its live production output has not been verified. Generated briefs are drafts; generated files are not automatically tested or production-reviewed.

## What was built during the submission period

Before Nov 11, 2026, no Xfree code, design, copy, or assets existed, according to the author. The public repository's first commit, dated Nov 22, contains only a README. The 53-file BuildHybridAI archive imported in PR #8 on Nov 23 was authored by Febin Francis and is licensed under Apache-2.0. The Xfree mockup was the author's visual reference; repository styling was rewritten. The stylesheet uses DM Sans and Space Mono from Google Fonts; no other third-party visual assets were reported. During the submission period, the author built the Firebase AI Logic integration, mode routing and per-prompt consent, SDK source and latency display, Firebase Auth and owner-only Firestore sync/rules/tests, and evidence documentation. Git history records these changes from Nov 23 to Nov 30, 2026. The separate `backend/` and `deploy/` directories are outside the Web/Chrome demo's inference path.

## How to evaluate

Open the live Studio URL. For a Cloud request, select **Cloud**, enter a harmless prompt, explicitly enable cloud processing for that prompt, and submit it. Check that a successful response displays the SDK source badge and latency. To check consent refusal, leave consent off and select Cloud; the app should refuse before calling the model. Never enter private or sensitive information into the public demo. Account and Firestore sync are optional.

## Limitations

- Web/Chrome is the only platform claimed in this entry. The Chrome extension is a local source package, not a Chrome Web Store release; Android and iOS are not included as working releases.
- On-device Gemini Nano is **unverified**. The successful Hybrid request reported `in_cloud` because Nano was unavailable in the test browser.
- The Studio shell requires a network connection for initial load. A loaded page's deterministic local workspace can continue through a connection drop; a cold offline reload fails. AI has not been shown to work offline.
- Cloud inference depends on provider availability and free-tier quotas.
- The Know Your Agent view uses simulated signals and makes no real-world decision. Briefs are planning suggestions, not code execution, tests, security review, or professional advice.

## Demo video

**Video URL:** [https://youtu.be/tjGrozFcwf4](https://youtu.be/tjGrozFcwf4) — public, 24 seconds. It shows a real consented Cloud request with the returned Firebase AI Logic source and latency. It does not show on-device inference.

## Evidence

See [`EVIDENCE.md`](EVIDENCE.md) for build identifiers, observed outcomes, and the distinction between completed and unverified checks.
