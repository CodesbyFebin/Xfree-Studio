# #BuildHybridAI — Xfree Studio submission draft

**Status:** Draft only. No Devpost entry or video has been submitted. Every video segment should be recorded from the final public build and included only if the indicated behavior is observed.

## Project name

**Xfree Studio — A Privacy-Explicit AI Build Brief Workspace**

**Tagline:** Turn an idea into a testable first step, with a visible choice about where AI runs.

**Platform:** Web / Chrome only

**Project URL:** https://xfree-studio.web.app
**Repository:** https://github.com/CodesbyFebin/Xfree-Studio

## Devpost paste-ready description — review draft

**What it does**

Xfree Studio helps indie developers, students, and small teams turn a software idea into a focused build brief and an editable starter workspace, with a visible choice about where inference runs. The live selector displays “Auto”, “On-device only”, and “Cloud only”; the runtime choice names are Hybrid, On-device, and Cloud, respectively. The current cloud model is `gemini-3.5-flash-lite`. Firebase AI Logic reports the inference source after a successful response, and the Studio status panel shows the source and elapsed time.

Cloud processing requires explicit consent for each prompt. In a browser where Gemini Nano was unavailable, a consented Hybrid request completed through Firebase AI Logic cloud and reported `in_cloud`. A separate consented Cloud request also reported `in_cloud`. With Cloud selected and consent off, the app refused the prompt and the filtered Network panel showed no Firebase AI Logic request. Device and Hybrid consent-off traces showed local-only routing and no cloud fallback; their Network requests were not separately captured. A synthetic restricted prompt (`password: x`) failed closed with consent enabled and emitted no matching request in the filtered Network panel.

The local starter workspace can create a deterministic template, edit files, preview the result, and export project JSON. These workspace actions continued after the network was disabled while the page was already loaded. The app shell requires network access to load; a cold offline reload failed. This is not offline AI. On-device Gemini Nano was not demonstrated. `gemini-3.8-flash` timed out in prior tests, so the current model is Flash-Lite; free-tier quotas apply.

Firebase AI Logic is imported in `frontend/src/ai.ts` (`getAI`, `getGenerativeModel`, `InferenceMode`) and called for every build-brief request. Hybrid maps to `PREFER_ON_DEVICE`, On-device to `ONLY_ON_DEVICE`, and Cloud to `ONLY_IN_CLOUD`. App Check is initialized before model creation, and the displayed source badge comes from the SDK response. Firebase Authentication and owner-only Firestore project sync are opt-in features. The app also calls Remote Config at startup; its published template is empty, so client defaults are active. Xfree Studio is an early-stage Web/Chrome app; AI outputs are drafts, and generated starter files are not automatically tested or production-reviewed.

**Evidence limits**

The current build has a verified Cloud result (`in_cloud`, 3,588 ms); the verified Hybrid cloud result (`in_cloud`, 3,130 ms) was captured on current source `668800d`. Network-panel guard checks were captured on immediately prior source `c08c904`, before a copy-only update that did not change AI routing code. No successful `on_device` result is claimed. No cold-start offline support is claimed. See [`EVIDENCE.md`](EVIDENCE.md) for the tested build, timing, and exact outcomes.

## Problem and audience

People with an early software idea often need help narrowing the user, first release, and next actions before they start building. Xfree Studio turns a short idea into a structured build brief, then offers a separate local template workspace for editing and previewing a starter. It is designed for independent builders, students, and small teams exploring an idea.

## How Firebase AI Logic is used

At runtime, `frontend/src/ai.ts` imports Firebase AI Logic’s `getAI`, `getGenerativeModel`, and `InferenceMode`, creates a model, and calls `generateContent` for every build-brief request. Hybrid maps to `PREFER_ON_DEVICE`, On-device to `ONLY_ON_DEVICE`, and Cloud to `ONLY_IN_CLOUD`. Firebase App Check is initialized before model creation. The source badge uses the SDK response’s `inferenceSource`; latency is measured by the client. The default model is `gemini-3.5-flash-lite`, selected from a client allowlist through Remote Config.

The live selector displays “Auto”, “On-device only”, and “Cloud only”. In `frontend/src/ai.ts`, the runtime choices are `Hybrid`, `On-device`, and `Cloud`, mapped to `PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`, and `ONLY_IN_CLOUD`, respectively. Each cloud-eligible prompt requires explicit, per-prompt consent. Without consent, Cloud mode returns a refusal before model creation. A privacy router keeps recognized sensitive-pattern prompts on-device. The UI labels a completed response only when Firebase AI Logic provides a recognized `inferenceSource`; it displays elapsed milliseconds and clears the badge on failure.

This source and routing behavior are implemented. The configured model default is `gemini-3.5-flash-lite`; prior tests with `gemini-3.8-flash` timed out. On current deployed app source `668800d`, a consented Cloud-only response returned `in_cloud` in 3,588 ms. A consented Hybrid request in a browser where Gemini Nano was unavailable returned `in_cloud` in 3,130 ms on current source `668800d`. With Cloud selected and consent off, the request was refused and the Network panel filtered to `firebasevertexai` showed zero matching requests. Device and Hybrid consent-off traces showed local-only routing and no cloud fallback; their Network requests were not separately captured. A synthetic restricted prompt (`password: x`) with consent enabled also failed closed and emitted zero matching requests in the filtered Network panel. Successful on-device inference remains unverified.

Firebase Authentication and Firestore can optionally save a user's own project and Trust Gate demo history. Firestore rules limit access to the owner and validate records. The Know Your Agent screen is a deterministic concept demonstration, not a production identity or transaction-authorization system. The local template generator is deterministic; a separate AI starter action uses Firebase AI Logic and validates generated files before showing them in a sandboxed preview. The Manifest V3 companion saves draft text locally and sends cloud work to the hosted app. The Hosting bundle was deployed on 2026-11-30 from source `668800d`; the Studio command HUD shows the selected mode, latest verified response source, and latency only after a successful response. Cloud and Hybrid brief-generation responses were verified on `668800d`; live AI-starter generation remains unverified. The extension is a local source package, not a Chrome Web Store release. The Remote Config backend template is still empty and must be reviewed and published before its parameters can override the app defaults.

## What changed during the submission period

The public repository history begins on Nov 22, 2026 with a README-only initialization; the first commits containing application source code follow on Nov 22. Commits during the contest period add the following:

- Firebase AI Logic build-brief generation through the Web SDK, with Hybrid, Device, and Cloud modes, explicit per-prompt consent, a privacy router, and SDK-reported source display.
- Firebase App Check, a token-availability diagnostic, and action-oriented AI error messages.
- Firebase Remote Config client defaults and kill switches for cloud AI and AI starter generation, with a cloud model allowlist.
- A separate structured Firebase AI Logic starter generation flow with source and latency receipts, bounded file output, isolated preview CSP, and local template fallback.
- A Manifest V3 side panel for local prompt drafts. It does not issue cloud requests; authenticated Firebase work continues on the reCAPTCHA-protected web origin.
- Optional Firebase Authentication and owner-only Firestore project sync, with emulator-tested access and payload rules.
- A local editable template workspace with in-browser preview and JSON export, plus a deterministic Know Your Agent concept screen.
- Product and guide pages with prerendered metadata and generated sitemap, robots, and LLM index files.

**Pre-existing code disclosure:** Before Nov 11, 2026, no Xfree code, design, copy, or assets existed (author confirmation). The repository's first commit, dated Nov 22, contains only a README. The 53-file BuildHybridAI archive imported in PR #8 on Nov 23 was authored by Febin Francis and is licensed under Apache-2.0. The Xfree mockup was an author-created visual reference; its styling was rewritten in the repository. The stylesheet loads DM Sans and Space Mono from Google Fonts; Google states its font families are released under open-source licenses ([Google Fonts](https://developers.google.com/fonts)). No other third-party visual assets were reported. During the submission period, the author built the Firebase AI Logic integration, mode routing and per-prompt consent, SDK-reported source and latency display, Firebase Auth and owner-only Firestore sync/rules/tests, and the evidence documentation. Git history records these changes between Nov 23 and Nov 30. The separate `backend/` and `deploy/` code are not used by the Firebase AI Logic demo and are not included in the platform claim.

## Limitations

- Only Web/Chrome is included in this project.
- On-device Gemini Nano was not demonstrated; it depends on supported desktop Chrome and a prepared local model.
- A consented Hybrid request on current source `668800d` returned source `in_cloud` while Gemini Nano was unavailable. A successful on-device response is not verified; the selected mode is not proof of the returned inference source.
- `gemini-3.8-flash` timed out in prior tests, so the current configured model is `gemini-3.5-flash-lite`. Cloud requests require explicit consent and are subject to provider availability and free-tier quotas. See [the evidence matrix](EVIDENCE.md).
- The Studio shell requires a network connection to load. After the page is loaded, deterministic local starter generation, editing, preview, and JSON export work if the connection drops. A cold offline reload failed with `ERR_INTERNET_DISCONNECTED`; no service-worker shell cache is present. This is not offline AI, and on-device Gemini Nano remains unverified.
- The Trust Gate uses simulated signals and does not make real banking or agent-identity decisions.
- Generated briefs are planning suggestions, not code execution, tests, security review, or professional advice.

## Judge instructions

Open the public project URL and try the workspace without signing in. To try a Cloud AI request, choose “Cloud only”, enter a harmless prompt, explicitly enable cloud processing for that prompt, and send it. Confirm the returned source badge rather than inferring the source from the mode. If Firebase quota or model availability prevents a response, treat it as a failed request. Do not put private or sensitive information into the demo. Account and Firestore sync are optional and are not required to evaluate the basic experience.

## Demo script (target: 2:30; record only real behavior)

### 0:00–0:20 — The product

Show the public Web/Chrome app. Say: “Xfree Studio helps someone turn an early software idea into a focused build brief and an editable starter.”

### 0:20–0:40 — Cloud consent refusal

Select “Cloud only”, leave consent off, and submit a harmless short prompt. Show “Cloud needs your consent for this prompt. No model request was sent.” Capture the browser Network panel filtered to Firebase AI Logic and confirm no prompt-bearing request occurred before claiming this network result. If not captured, describe only the visible refusal.

### 0:40–1:20 — Verified Cloud path

Enable consent for this prompt only, submit a short harmless idea, and wait for the real result. Keep the source badge visible. This segment is usable only if the final deployed build completes and reports `in_cloud`. If it fails or no source is shown, omit the success claim and retain the honest failure in the recording.

### 1:20–2:05 — Local starter workspace

Load Studio while online, then disable the browser network without reloading. Create a local template, edit a file, show the preview, and export the project JSON. Say: “Once the page is loaded, creating, editing, previewing and exporting a local starter works if the connection drops.” Do not imply cold-start support or offline AI, and do not suggest the model generated the deterministic template files.

### 2:05–2:30 — Close

Show the three mode choices and summarize the consent boundary. Say that the source badge reflects the SDK response. Mention the unverified local/Hybrid limitation if neither path was captured successfully.

**Optional cut-in:** show a Device or Hybrid result only after a real final-build request returns the corresponding `on_device` or `in_cloud` source. Never fabricate a badge, use a mock, or splice a failed request into a success.

## Readiness checklist

- [ ] Confirm the submission-period changes against git history and complete the pre-existing-code disclosure.
- [x] Deploy current source `668800d`. Firebase CLI confirmed the Hosting site; the release identifier was unavailable because the Firebase Hosting API is disabled, and was not enabled for lookup.
- [x] Verify consented Cloud (`in_cloud`, 3,588 ms) and Hybrid (`in_cloud`, 3,130 ms) on current deployed source `668800d`.
- [x] On `c08c904`, verify Cloud consent-off refusal and the restricted-prompt failure with zero matching `firebasevertexai` Network requests. Device and Hybrid consent-off traces showed `ONLY_ON_DEVICE` and no fallback; their Network requests were not separately captured. PR #34 changed copy only; AI routing code was unchanged in `668800d`.
- [x] Test local workspace editing and export after disabling the network in-session. Cold offline reload fails; use only the qualified wording above.
- [x] Capture a consented Hybrid result and SDK source on current source `668800d` (`PREFER_ON_DEVICE` → `in_cloud`).
- [ ] Capture successful on-device Gemini Nano inference; otherwise retain “Unverified.”
- [ ] Record a real English video no longer than three minutes, make it publicly viewable on YouTube, and add its URL to the eventual entry.
- [ ] Verify current Devpost form fields and official deadline before submission.
- [ ] Add no credentials, debug tokens, prompt transcripts, or personal information to the public repository or submission.

The official rules currently list the deadline as Nov 30, 2026 at 2:00 p.m. Pacific Time (Dec 1, 2026 at 3:30 a.m. India time). Recheck [the official rules](https://firebasehybridaihackathon.devpost.com/rules) before acting; this document is not a submission.
