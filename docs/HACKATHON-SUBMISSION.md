# #BuildHybridAI 2026 — Xfree Studio submission draft

## Project name

**Xfree Studio — Idea to Build Brief**

**Platform:** Web (Chrome)

## One-line pitch

Turn a rough product idea into a focused first-release plan, with Firebase AI Logic supporting local, hybrid, and cloud modes behind explicit per-prompt cloud consent.

## Project description

Most people with a useful software idea get stuck before the first commit: the audience is vague, the MVP is too big, and the next step is unclear. Xfree Studio turns one short idea into a concrete build brief: a target user, the problem, a scoped MVP, an ordered build sequence, and the biggest risks.

The brief is powered by Firebase AI Logic. Local-only, Hybrid, and Cloud-only modes are available. Prompts are treated as `LOCAL_ONLY` until the user explicitly allows cloud processing; sensitive-pattern routing remains local-only. Hybrid prefers Chrome's on-device Gemini Nano and may use Firebase cloud only after consent. Each successful response reports the SDK's actual inference source. Firebase App Check protects AI Logic calls, while optional Firebase Authentication and Cloud Firestore sync user-owned project work.

Xfree Studio is for indie builders, students, and small teams who need to turn an idea into a testable first release with a visible choice about whether a prompt may be processed in the cloud.

The source configuration targets `gemini-3.5-flash-lite`, which Firebase documents as an ultra-fast, billing-not-required model. Earlier successful `gemini-3.8-flash` traces predate this model change and do not prove the new cloud model works in this project. Do not claim success until a response and source are observed. The starter workspace uses local templates to create editable HTML, CSS, JavaScript, and a specification, with an in-browser preview and optional owner-only Firestore sync.

## What changed during the hackathon

- Replaced the assistant's placeholder responses with real Firebase AI Logic `generateContent` calls.
- Added Hybrid, Device-only, and Cloud-only inference modes and a visible `inferenceSource` result badge.
- Added on-device model preparation and progress feedback for Chrome desktop.
- Added Firebase App Check with reCAPTCHA Enterprise and a local debug-token flow.
- Reworked the landing page around the idea-to-build-brief use case and explicit inference choices.
- Added a fail-closed privacy router and prompt-level cloud consent.
- Added the Know Your Agent concept demo with explainable factors and optional owner-only Firestore history. The signals are simulated; the feature is not a banking integration.
- Added pre-rendered product and guide pages plus sitemap, robots, and LLM index outputs.

## Three-minute demo outline

**0:00–0:20 — The problem**  
Show the short idea input: “A study planner for students who keep losing track of assignments.” Say that the hard part is turning that thought into a first useful release.

**0:20–0:45 — Hybrid setup**  
On a supported Chrome desktop, choose Hybrid and prepare Gemini Nano. Show the consent state before the request. Explain that model availability and download depend on the device.

**0:45–1:20 — Local result**  
With the app loaded and Gemini Nano ready, turn off Wi-Fi, select Device, and send the idea. Show the actual `GEMINI NANO · ON DEVICE` badge and the generated user, problem, MVP, build sequence, and risks. Point out that the result reports the SDK's inference source, rather than guessing based on the selected mode.

**1:20–1:50 — Explicit cloud choice**  
Restore Wi-Fi, explicitly allow cloud processing for a harmless prompt, choose Cloud, and send it. Show the cloud source badge. If the request fails due to quota or capacity, show the error honestly and omit a successful-cloud claim.

**1:50–2:20 — Real fallback**  
Open the app in a second browser environment without an available on-device model, enable consent for a harmless prompt, leave Hybrid selected, and send it. Show cloud fallback only if the SDK completes the request and reports the cloud source. Otherwise omit this segment.

**2:20–2:45 — Product loop**  
Open Projects, create a local starter from the brief, edit a file, and show the sandboxed preview. Explain that Firebase sign-in and private Firestore sync are optional for project persistence.

**2:45–3:00 — Close**  
Restate the value: a clear first step for a builder, with a visible choice about where the AI runs.

## Verified readiness snapshot — 2026-11-29

- **Source repository:** [CodesbyFebin/Xfree-Studio](https://github.com/CodesbyFebin/Xfree-Studio), public with Apache-2.0. PRs #9–#15 are merged; the current application code on `main` is `8005197`. GitHub Verify and Security workflows passed on this commit.
- **Live demo:** [xfree-studio.web.app](https://xfree-studio.web.app). Firebase CLI reports the live-channel release at 2026-11-29 16:40:05 project-local time. It includes the per-prompt consent and App Check diagnostic changes merged in PR #15. The homepage, Studio, sitemap, robots, LLM index, privacy page, and Firebase AI page returned HTTP 200 after deployment.
- **Build:** production frontend build passed with the authorized Firebase web config and App Check site key; it generated the SEO pages, sitemap, robots file, and LLM index. Vite reports a non-blocking warning for the Firebase SDK chunk size.
- **Firebase account/project:** project `xfree-studio` is on the Spark no-cost plan. Firebase AI Logic monitoring is enabled for the registered `XFree Studio Web` app. The AI Logic App Check panel showed enforcement enabled and replay protection off; aggregate App Check metrics showed verified requests and no unverified traffic in the displayed interval. The Studio's App Check diagnostic obtained a token, which does not by itself prove AI Logic accepted it.
- **Inference evidence:** the AI Logic dashboard's last-24-hour view shows four `gemini-3.8-flash` traces (two successful, two failed; 50% success rate; 4.22-minute p95). Successful traces contain generated text but predate the latest Hosting release and do not prove the current build. The latest visible Hybrid failure is `DEADLINE_EXCEEDED` at about 2.97 minutes. The deployed UI showed consent enabled and a `PREFER_ON_DEVICE` route trace; no response or inference-source badge from the current deployed build has been verified. The browser Network panel was not captured. No local on-device run or real cloud fallback has been captured.
- **Video and entry:** no demo video has been recorded or published, and no Devpost submission has been made.
- **Official deadline:** November 30, 2026 at 2:00 p.m. Pacific Time (December 1, 2026 at 3:30 a.m. India time), per the [official rules](https://firebasehybridaihackathon.devpost.com/rules). Recheck the event page before final submission.

**Submission blockers:** diagnose the current deployed timeout; capture a real successful inference result/source badge from the current build (and a true on-device run for any offline claim); record and review the under-three-minute English demo; then complete the Devpost entry. Do not replace the result with a mock or claim a path that did not succeed.

## Submission readiness checklist

- [x] Verify Firebase AI Logic monitoring and App Check enforcement in Firebase Console; current Hybrid timeout remains unresolved.
- [x] Build with valid public Firebase web config and the production App Check site key; registered app and target project confirmed.
- [ ] Verify the consent-off privacy boundary in the browser network panel.
- [ ] Verify a successful on-device response and a successful consented cloud response. Verify a real fallback only if observed on an unsupported environment.
- [ ] Verify optional Auth and Firestore sync with two accounts and confirm cross-user access is denied.
- [x] Deploy the updated frontend to Firebase Hosting using the production Firebase web config and App Check site key.
- [x] Run a current production build; the full inference demo remains unverified.
- [x] Check homepage, Studio, sitemap, robots, LLM index, and representative pre-rendered pages after deployment.
- [x] Confirm the public GitHub repository shows the Apache-2.0 license and project details.
- [ ] Upload a Public YouTube demo with English audio or subtitles, no longer than three minutes, and link it in the Devpost entry.
- [ ] Include the public repository and hosted demo URL in the Devpost submission.

Do not submit claims about on-device or cloud execution until the corresponding successful response and source badge have been observed in the deployed app. On-device inference for the web requires Firebase JS SDK 12.5.0+ and desktop Chrome 139+; Chrome may need its Prompt API enabled and the Gemini Nano model downloaded.
