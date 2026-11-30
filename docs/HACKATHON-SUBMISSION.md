# #BuildHybridAI — Xfree Studio submission draft

**Status:** Draft only. No Devpost entry or video has been submitted. Every video segment should be recorded from the final public build and included only if the indicated behavior is observed.

## Project name

**Xfree Studio — A Privacy-Explicit AI Build Brief Workspace**

**Tagline:** Turn an idea into a testable first step, with a visible choice about where AI runs.

**Platform:** Web / Chrome

**Project URL:** https://xfree-studio.web.app
**Repository:** https://github.com/CodesbyFebin/Xfree-Studio

## Problem and audience

People with an early software idea often need help narrowing the user, first release, and next actions before they start building. Xfree Studio turns a short idea into a structured build brief, then offers a separate local template workspace for editing and previewing a starter. It is designed for independent builders, students, and small teams exploring an idea.

## How Firebase AI Logic is used

At runtime, `frontend/src/ai.ts` imports Firebase AI Logic's `getAI`, `getGenerativeModel`, and `InferenceMode`, creates a model, and calls `generateContent`. The cloud model defaults to `gemini-3.5-flash-lite` and can be selected from a client allowlist through Remote Config. Firebase App Check is required to initialize the AI client.

The UI offers Auto (Hybrid), On-device only, and Cloud only choices. Auto prefers on-device inference; On-device is local-only; Cloud is cloud-only. Each cloud-eligible prompt requires explicit, per-prompt consent. Without consent, Cloud mode returns a refusal before model creation. A privacy router keeps recognized sensitive-pattern prompts on-device. The UI labels a completed response only when Firebase AI Logic provides a recognized `inferenceSource`; it displays elapsed milliseconds and clears the badge on failure.

This source and routing behavior are implemented. On deployed app source `625a68a`, a consented Cloud-only response returned `in_cloud` in 2.990 seconds. A later consented Hybrid request, when Gemini Nano was unavailable in the browser, returned `in_cloud` in 3.870 seconds. Successful on-device inference remains unverified. The app's consent-off and sensitive-prompt UI guards were observed, but a browser Network panel was unavailable; do not claim packet-level proof that no request was emitted.

Firebase Authentication and Firestore can optionally save a user's own project and Trust Gate demo history. Firestore rules limit access to the owner and validate records. The Know Your Agent screen is a deterministic concept demonstration, not a production identity or transaction-authorization system. The local template generator is deterministic; a separate AI starter action uses Firebase AI Logic and validates generated files before showing them in a sandboxed preview. The Manifest V3 companion saves draft text locally and sends cloud work to the hosted app. The Hosting bundle was deployed on 2026-11-30 from source `c08c904`; the Studio command HUD shows the selected mode, latest verified response source, and latency only after a successful response. The most recent verified AI responses belong to earlier source `625a68a`; AI-starter live inference remains unverified. The extension is a local source package, not a Chrome Web Store release. The Remote Config backend template is still empty and must be reviewed and published before its parameters can override the app defaults.

## What changed during the submission period

The public repository history begins on Nov 22, 2026 with a README-only initialization; the first commits containing application source code follow on Nov 22. Commits during the contest period add the following:

- Firebase AI Logic build-brief generation through the Web SDK, with Hybrid, Device, and Cloud modes, explicit per-prompt consent, a privacy router, and SDK-reported source display.
- Firebase App Check, a token-availability diagnostic, and action-oriented AI error messages.
- Firebase Remote Config client defaults and kill switches for cloud AI and AI starter generation, with a cloud model allowlist.
- A separate structured Firebase AI Logic starter generation flow with source and latency receipts, bounded file output, isolated preview CSP, and local template fallback.
- An offline Manifest V3 side panel for prompt drafts. It does not issue cloud requests; authenticated Firebase work continues on the reCAPTCHA-protected web origin.
- Optional Firebase Authentication and owner-only Firestore project sync, with emulator-tested access and payload rules.
- A local editable template workspace with in-browser preview and JSON export, plus a deterministic Know Your Agent concept screen.
- Product and guide pages with prerendered metadata and generated sitemap, robots, and LLM index files.

**Pre-existing code disclosure:** Git history establishes that this repository was initialized during the contest period and contained only a README at initialization. Git history cannot establish whether files imported later from an archive, images, designs, or other project repositories were created before Nov 11. Before submitting, disclose any such pre-existing assets and identify who created them. Do not describe those files as new work solely because their import commit is dated during the contest. The separate `backend/` and `deploy/` code are not used by the Firebase AI Logic demo and are not included in the platform claim.

## Limitations

- Only Web/Chrome is included in this project.
- On-device availability depends on supported desktop Chrome and a prepared local Gemini Nano model. No successful on-device response is currently verified.
- The consented Hybrid-to-cloud path has been observed once with source `in_cloud`; a successful on-device response is not verified. The interface's selected mode is not proof of the returned inference source.
- Cloud requests require explicit consent and are subject to Firebase model availability and quota. The latest recorded results are in [the evidence matrix](EVIDENCE.md).
- The app's offline workspace behavior needs a real offline smoke test before describing it in a video. AI is not claimed to work offline.
- The Trust Gate uses simulated signals and does not make real banking or agent-identity decisions.
- Generated briefs are planning suggestions, not code execution, tests, security review, or professional advice.

## Judge instructions

Open the public project URL and try the workspace without signing in. To try a Cloud AI request, choose Cloud, enter a harmless prompt, explicitly enable cloud processing for that prompt, and send it. Confirm the returned source badge rather than inferring the source from the mode. If Firebase quota or model availability prevents a response, treat it as a failed request. Do not put private or sensitive information into the demo. Account and Firestore sync are optional and are not required to evaluate the basic experience.

## Demo script (target: 2:30; record only real behavior)

### 0:00–0:20 — The product

Show the public Web/Chrome app. Say: “Xfree Studio helps someone turn an early software idea into a focused build brief and an editable starter.”

### 0:20–0:40 — Cloud consent refusal

Select Cloud, leave consent off, and submit a harmless short prompt. Show “Cloud needs your consent for this prompt. No model request was sent.” Capture the browser Network panel filtered to Firebase AI Logic and confirm no prompt-bearing request occurred before claiming this network result. If not captured, describe only the visible refusal.

### 0:40–1:20 — Verified Cloud path

Enable consent for this prompt only, submit a short harmless idea, and wait for the real result. Keep the source badge visible. This segment is usable only if the final deployed build completes and reports `in_cloud`. If it fails or no source is shown, omit the success claim and retain the honest failure in the recording.

### 1:20–2:05 — Local starter workspace

Open the Projects workspace, create a template, edit a file, show the preview, and export if these steps are verified on the final build. Only call this “offline” if the same workflow has also been completed with the browser network disabled. Do not suggest the model generated the template files.

### 2:05–2:30 — Close

Show the three mode choices and summarize the consent boundary. Say that the source badge reflects the SDK response. Mention the unverified local/Hybrid limitation if neither path was captured successfully.

**Optional cut-in:** show a Device or Hybrid result only after a real final-build request returns the corresponding `on_device` or `in_cloud` source. Never fabricate a badge, use a mock, or splice a failed request into a success.

## Readiness checklist

- [ ] Confirm the submission-period changes against git history and complete the pre-existing-code disclosure.
- [ ] Deploy the exact verified commit and capture its Hosting release/version identifier.
- [ ] Re-run one Cloud-only consented request on that deployment; record its returned source and elapsed time in `docs/EVIDENCE.md`.
- [ ] Capture the consent-off browser Network panel and mark the result in `docs/EVIDENCE.md`.
- [ ] Test local workspace editing and export while offline before claiming offline workspace behavior.
- [ ] Capture on-device or Hybrid only if a real result and SDK source are observed; otherwise retain “Unverified.”
- [ ] Record a real English video no longer than three minutes, make it publicly viewable on YouTube, and add its URL to the eventual entry.
- [ ] Verify current Devpost form fields and official deadline before submission.
- [ ] Add no credentials, debug tokens, prompt transcripts, or personal information to the public repository or submission.

The official rules currently list the deadline as Nov 30, 2026 at 2:00 p.m. Pacific Time (Dec 1, 2026 at 3:30 a.m. India time). Recheck [the official rules](https://firebasehybridaihackathon.devpost.com/rules) before acting; this document is not a submission.
