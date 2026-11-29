# XFree Studio — Implementation Build Plan

**Goal:** take the current repository and produce a verifiable, honest #BuildHybridAI Devpost submission. This plan records code work separately from Firebase Console state, real-device inference evidence, public publishing, and submission work.

**Implementation snapshot:** repository `main` was checked at `a8b523a`; the deployed app source is fixed at commit `625a68a` (Hosting version `9e9c00bc47caab4d`). The app includes the Nano user-gesture fix, `gemini-3.5-flash-lite`, and classified provider errors. A Cloud-only request returned source `in_cloud` in 2,990 ms, and a consented Hybrid request returned `in_cloud` in 3,870 ms on that deployed app. A successful Gemini Nano/on-device response remains unverified. See [the repository audit](../AUDIT.md) and [evidence matrix](EVIDENCE.md) for the current evidence snapshot.

**Status convention:** `[x]` means verified in the repository or in a recorded check; `[~]` means reported by the project owner but not independently re-verified in this checkout; `[ ]` means outstanding. Update the status only when evidence is available.

**Source of truth:** code, test output, Firebase Console state, and observed live behavior. Draft copy and this plan are not proof that a feature worked.

## 1. Definition of success

The project is ready for submission when all twelve criteria below have evidence.

1. [x] The public repository contains the Apache-2.0 license.
2. [x] The interactive app has a working Studio route and editable local starter workspace.
3. [x] The app integrates Firebase AI Logic for build-brief requests and offers Local, Hybrid, and Cloud choices.
4. [x] A prompt is `LOCAL_ONLY` until the user explicitly allows cloud processing; restricted prompts remain blocked from cloud by the privacy router.
5. [x] The UI reports the inference source and a privacy-routing trace after successful inference; it reports failed requests as errors.
6. [x] Firebase Authentication and owner-scoped Firestore project sync are optional; project rules validate ownership, path, and content constraints.
7. [x] Know Your Agent is labeled as a deterministic concept demo; the optional Firestore history is owner-only and append-only.
8. [x] Frontend production build, Firestore Emulator rules suite, Rust format, Rust Clippy, and Rust tests pass on the implementation branch.
9. [x] The actual Firebase project, AI Logic provider/model, production App Check enforcement, and Spark billing plan are checked in Console; recheck quota and availability immediately before recording.
10. [ ] At least one successful on-device response and one successful cloud response are captured from real supported environments; a real Hybrid fallback is shown only if it is observed.
11. [x] The updated build is deployed after merge, and direct requests to the homepage, Studio, and guide routes return HTTP 200.
12. [ ] A public demo video under three minutes is published, the Devpost fields are completed, and a final checklist is signed off.

A search rank, hackathon placement, free quota, and model availability cannot be guaranteed by this implementation plan.

## 2. Current state and boundaries

- The branch uses React, Vite, Firebase AI Logic, Firebase App Check, Firebase Authentication, Cloud Firestore, and a separate Rust workspace.
- `/` and 19 editorial pages are pre-rendered during the frontend build; `/studio` remains the interactive application route.
- The build also creates `sitemap.xml`, `robots.txt`, and `llms.txt`. These make pages discoverable; they do not guarantee search or answer-engine ranking.
- Studio's Gemini Project Brief Copilot is separate from deterministic template scaffolding. Do not say Gemini generated, tested, or deployed the starter files.
- Local-only mode requires a supported on-device browser/model. Hybrid can use cloud only after the user grants prompt-level consent. Cloud mode also requires that consent.
- The Know Your Agent calculation uses supplied demo signals. It does not inspect a bank session, cryptographically verify credentials, or establish the identity of a real agent.
- The Rust API is a separate development/demo service. It is unauthenticated and must not be exposed to untrusted users.
- Firebase Console shows AI Logic monitoring enabled, App Check enforcement, and the Spark plan. Earlier `gemini-3.8-flash` traces included repeated `DEADLINE_EXCEEDED` errors after about 2.97 minutes. The current hosted `gemini-3.5-flash-lite` Cloud-only path has since returned a verified response and `in_cloud` source in 2,936 ms.
- The app's App Check diagnostic obtains a standard App Check token. A successful current-build cloud response separately confirms the Firebase AI Logic route works; it does not prove local Nano inference or Hybrid fallback.
- Earlier project-owner notes reported model-capacity errors and an exhausted Spark quota. Treat those as history; recheck current quota before recording.
- The project owner reported limited free disk space and no supported on-device model download on the prior Mac. Use a suitable second desktop Chrome profile/device for the local demonstration.

## 3. Prerequisites

### Accounts and access

- [ ] Firebase/Google account with access to project `xfree-studio`.
- [x] GitHub access to `CodesbyFebin/Xfree-Studio`; PR #9 is merged.
- [ ] A YouTube account able to publish a Public or Unlisted video accepted by the event.
- [ ] A Devpost account and the correct hackathon team/workspace.
- [ ] The event's exact submission deadline, rules, video policy, and allowed project start date rechecked on its official page.

### Local tools

- [x] Node 22+ workflow in CI; `frontend/package-lock.json` supports `npm ci`.
- [x] Rust toolchain with `rustfmt` and Clippy in CI; JDK for the Firestore Emulator.
- [ ] Firebase CLI authenticated for the intended Google account before deployment.
- [ ] A desktop Chrome profile meeting current Firebase AI Logic on-device requirements.
- [ ] Enough free storage to download the on-device model and enough memory for a clean recording session.
- [ ] A screen recorder, microphone, and optional captions/editor.

### Safe configuration

- [x] `.env.example` files use blank placeholders and no service-account secrets.
- [ ] Obtain the Firebase Web config and App Check site key from the authorized project owner or Console.
- [ ] Store build-time public config only in the intended local environment or CI secrets/variables.
- [ ] Keep service-account credentials, reCAPTCHA Enterprise secret keys, App Check debug tokens, and private credentials out of all `VITE_*` variables and Git history.
- [ ] Confirm billing remains on the intended plan. Do not enable paid billing as a workaround without explicit owner approval.

## 4. Phase 1 — Firebase provisioning and verification

### 1.1 Confirm project identity

- [ ] Sign into the correct Google account and open Firebase project `xfree-studio`.
- [ ] Confirm the project ID, project number, and billing plan before editing settings.
- [ ] Check whether the Web app registration exists. If it does, reuse it rather than creating a duplicate.
- [ ] Confirm Hosting site `xfree-studio.web.app` and the production domains in Authorized domains.
- [ ] Record the verification date and non-sensitive project identifiers in the audit log.

**Evidence:** screenshot or written Console observation showing project ID, Web app registration, Hosting site, and plan. Redact emails, tokens, and unrelated project data.

### 1.2 Verify Firebase AI Logic onboarding

- [ ] Open Firebase AI Logic for the project and confirm onboarding is complete.
- [ ] Confirm the selected Gemini API provider and the model identifier currently configured in `frontend/src/ai.ts`.
- [ ] Confirm the provider's current terms have been accepted by the project owner.
- [ ] Confirm AI Logic is enabled for the registered Web app.
- [ ] Verify model availability, regional support, quotas, and the current no-cost limit in the Console or provider documentation.
- [ ] Record a redacted screenshot or Console note. Do not paste API secrets or user data into the repository.

**Acceptance:** a harmless public prompt succeeds in Cloud mode from the deployed site, and Firebase monitoring identifies the cloud request. If it fails due to capacity or quota, record the exact error and stop retrying until reset or approved quota changes.

### 1.3 Configure App Check for local development

- [ ] Use the Firebase Emulator Suite for Auth and Firestore tests.
- [ ] Follow the official Firebase AI Logic local-development instructions for an App Check debug provider if needed.
- [ ] Register the generated debug token in the correct App Check project only for local development.
- [ ] Keep debug-token code gated to development builds and confirm the production build does not connect to localhost or expose debug behavior.
- [ ] Remove/disable debug token configuration before production deployment.

**Acceptance:** local emulator rules tests pass, and the local AI request uses only the authorized development App Check path. Never commit debug tokens.

### 1.4 Configure production App Check

- [ ] Verify the registered Web app is associated with reCAPTCHA Enterprise or the provider required by the Firebase project.
- [ ] Confirm the production hostname and any approved custom hostname in the provider's allowed domains.
- [ ] Confirm the public site key is configured in the deployment environment and the secret remains in Console.
- [ ] Confirm App Check enforcement is enabled for Firebase AI Logic only after valid production attestation is available.
- [ ] Test a request from a clean browser profile and inspect App Check metrics for verified and rejected requests.
- [ ] Record any browser-specific storage or content-blocker exceptions. Prefer explaining a browser limitation over instructing users to weaken global privacy settings.

**Acceptance:** the production request obtains a valid App Check token; App Check does not serve as proof of AI, agent, or human identity.

### 1.5 Optional Remote Config model selection

- [ ] Decide whether a remotely configurable cloud model is useful for this release.
- [ ] If approved, define a Remote Config key such as `cloud_model` with a safe, documented default and a validated allowlist.
- [ ] Implement client retrieval with a bounded fetch interval and fallback to the checked-in default when Remote Config is unavailable.
- [ ] Add tests for unknown values, missing config, and a fetch failure.
- [ ] Confirm the selected model appears in the trace and does not reveal secrets.
- [ ] Document that a model name in the UI is configuration, not proof that a response succeeded.

**Current status:** Remote Config model selection is not implemented in this branch. Treat this as optional polish unless the event requirements make it necessary.

### 1.6 Verify Auth and Firestore

- [ ] Confirm the enabled providers match the app's actual controls; avoid advertising unused sign-in methods.
- [ ] Review `firestore.rules` and `frontend/tests/firestore.rules.test.mjs` after any schema change.
- [ ] Run the Emulator rule suite before deploying rules.
- [ ] Test two accounts: each can read/write its own projects and trust-history records but cannot read the other account's records.
- [ ] Test anonymous reads/writes are denied.
- [ ] Test malformed project paths, oversized files, forged `ownerId`, invalid Trust Gate values, Trust Gate updates, and unauthorized deletes.
- [ ] Confirm project creation time remains stable on updates.
- [ ] Do not store borrower names, bank account identifiers, voice recordings, credentials, or other sensitive financial data in the demo.

**Acceptance:** emulator tests pass and the deployed rules match the checked-in rules. A client-side score is not an authorization engine for real banking transactions.

## 5. Phase 2 — Local verification

### 2.1 Reproduce CI checks

From the repository root:

```sh
cargo fmt --manifest-path backend/Cargo.toml --all -- --check
cargo clippy --manifest-path backend/Cargo.toml --workspace --all-targets -- -D warnings
cargo test --manifest-path backend/Cargo.toml --workspace
```

Then from `frontend/`:

```sh
npm ci
npm run build
npm test
```

- [x] These checks passed on commit `8f4a9be` locally and GitHub Actions reported pass on the PR head.
- [ ] Re-run them after every code or rules change and record the new commit SHA.
- [ ] Keep `frontend/package-lock.json` in sync with `package.json`.
- [ ] Use `npm ci` for reproducible install. `npm test` starts the pinned Firestore Emulator and runs the rules suite; `npm run test:rules` expects an emulator already running.
- [ ] Do not claim unit, accessibility, browser, or live-provider coverage that was not run.

### 2.2 Review build artifacts

- [x] The current build pre-renders the home page, the SEO library, and a static Studio entry page.
- [x] The current build generates a sitemap, robots file, and LLM index file.
- [ ] Inspect representative output files in `frontend/dist/` after a fresh build.
- [ ] Verify canonical URLs, titles, descriptions, Open Graph tags, JSON-LD, and internal links on at least one feature page and one guide page.
- [ ] Confirm the page language, mobile viewport, favicon/logo, and theme color render correctly.
- [ ] Review the Firebase SDK bundle-size warning. Consider chunk splitting only after checking that it improves real load metrics and does not break lazy loading.
- [ ] Do not tune SEO copy solely to repeat a keyword; each page must answer a distinct user question accurately.

### 2.3 Run the manual smoke matrix

Use a fresh browser profile and mark **Pass**, **Fail**, or **Not available**. Save the date, browser version, device capability, and redacted evidence.

| # | Scenario | Expected observation | Result/evidence |
|---|---|---|---|
| 1 | Load `/` in a clean profile | Home page renders; Studio CTA works | [ ] |
| 2 | Load `/studio` directly | Interactive Studio shell renders | [ ] |
| 3 | Load one product page directly | Static HTML and metadata render before app JS | [ ] |
| 4 | Open Studio from a landing CTA with a prompt | Prompt is carried into Studio | [ ] |
| 5 | Submit with cloud consent off, Hybrid selected | Privacy router denies cloud; source is local or request fails closed | [ ] |
| 6 | Submit a clearly sensitive/secret-like prompt | Router forces local-only; no cloud request occurs | [ ] |
| 7 | Choose Device-only on supported Chrome | Local response reports `on_device`; no cloud fallback | [ ] |
| 8 | Choose Hybrid with explicit consent on supported Chrome | Local inference is preferred; actual source is displayed | [ ] |
| 9 | Use an environment without a local model, Hybrid + consent | Cloud fallback is shown only if it actually succeeds and reports cloud source | [ ] |
| 10 | Choose Cloud with explicit consent | Firebase AI Logic request is sent; cloud source or clear failure is shown | [ ] |
| 11 | Simulate quota/network/provider failure | Friendly error; no fabricated result/source; retry remains user-initiated | [ ] |
| 12 | Build, edit, preview, save/export a starter | Files stay local unless the user explicitly signs in and saves to cloud | [ ] |

**Do not change a row to Pass based only on code inspection.**

### 2.4 Verify the privacy boundary in the network panel

- [ ] Start recording network activity before loading Studio.
- [ ] Use a harmless unique test phrase that contains no personal or confidential information.
- [ ] Submit with consent off and verify no prompt-bearing request goes to Firebase AI Logic or another cloud model endpoint.
- [ ] Submit a locally restricted phrase and verify the router denies cloud even if consent is checked.
- [ ] Enable consent, select Hybrid, submit a separate harmless phrase, and observe the request and resulting inference source.
- [ ] Note that Firebase telemetry may include metadata; distinguish prompt payloads from telemetry and App Check calls.
- [ ] Save a redacted HAR or screenshot only if safe; remove cookies, auth tokens, App Check tokens, query secrets, and unrelated traffic before sharing.

**Acceptance:** a reviewer can follow the evidence from selected mode and consent state to actual inference source. A UI label alone is not network evidence.

## 6. Phase 3 — Optional polish backlog

Only schedule polish after the submission's core requirements and proof are complete.

### 3.1 Model and trace clarity

- [ ] Display the active model identifier from the actual validated configuration.
- [ ] Include mode, consent decision, privacy label, source, and elapsed time in the trace.
- [ ] Exclude prompt text, auth tokens, and other sensitive values from telemetry and visible traces.
- [ ] Label latency as client-observed request duration, not provider-internal model latency.

### 3.2 Friendly Firebase errors

- [ ] Map known network, App Check, permission, unsupported-device, model-capacity, and quota failures to concise user messages.
- [ ] Preserve a diagnostic code and original cause for development-only logs.
- [ ] Do not suggest repeated retries when the response indicates a quota reset time.
- [ ] Never turn a failed response into a cached or fabricated success badge.
- [ ] Add tests for each known mapping and unknown error fallback.

### 3.3 Frontend performance

- [ ] Inspect the Vite bundle report and confirm which Firebase modules are included in the initial route.
- [ ] Lazy-load Studio, Trust Gate, and AI-only modules where it improves route startup.
- [ ] Configure manual chunks only if measurement supports the split.
- [ ] Compare initial compressed bytes and a real browser load before/after the change.
- [ ] Keep build warnings visible until the underlying size is understood; do not suppress a warning only to make CI look green.

### 3.4 Accessibility review

- [ ] Navigate homepage, Studio, consent controls, editor, preview tabs, authentication, and Trust Gate using keyboard only.
- [ ] Check visible focus, semantic headings, labels, button names, live-status announcements, and error announcements.
- [ ] Test reduced-motion preference and sufficient contrast on both dark and light themes.
- [ ] Verify small viewport reflow, zoom to 200%, and non-color-only status cues.
- [ ] Run an automated accessibility scan, then review each finding manually.
- [ ] Fix critical blockers before submission; list any remaining known limitations honestly.

### 3.5 Firebase Agent Skills

- [ ] Decide whether the Firebase Agent Skills package helps maintainers work with the repo.
- [ ] If used, follow its official installation instructions in a developer environment only.
- [ ] Review the installed skills and generated files before committing anything.
- [ ] Do not mistake an agent skill installation for app integration, Firebase Console setup, or runtime security.

## 7. Phase 4 — Merge and deployment

### 4.1 GitHub review

- [x] PRs #9–#16 are merged into `main`; app code is `8005197` and docs snapshot is `986e5ec`.
- [x] GitHub Verify and Security Actions passed on the app-code revision.
- [x] Review the merged PR diff and confirm `.env.local`, build outputs, debug tokens, and credentials are absent.
- [x] Confirm the Apache-2.0 license is visible at the repository root.
- [x] Record the merge commit SHA and verify `main` Actions pass after merge.

### 4.2 Firebase Hosting deployment

- [x] Confirm the live Hosting channel is `https://xfree-studio.web.app` and the project is `xfree-studio`.
- [x] Confirm the authorized Firebase account can see the project and registered web app.
- [x] Build the production frontend with the Firebase web config and App Check site key in ignored local environment configuration.
- [ ] Check that no debug flags or local emulator endpoints are baked into the production bundle.
- [ ] Deploy Firestore rules only if Console/rules audit confirms the target project and expected changes.
- [x] Deploy Hosting after the PR is merged and the production build is verified.
- [x] Record that the live channel contains the current consent, Nano gesture, and Flash-Lite model updates; exact release/version identifiers were not captured.
- [ ] Do not switch to paid billing, delete data, alter auth providers, or change App Check enforcement without clear owner authorization.

Example Hosting-only command, from the repository root, after project and build are confirmed:

```sh
npx --yes firebase-tools@14.27.0 deploy --only hosting --project xfree-studio
```

### 4.3 Post-deploy checks

- [x] Request `/`, `/studio/`, `/sitemap.xml`, `/robots.txt`, `/llms.txt`, and representative guide URLs after deployment; all returned HTTP 200.
- [x] Confirm the homepage canonical URL, frontend script/style loading in the browser, and the Studio route.
- [ ] Test mobile and desktop layouts from a clean browser profile.
- [ ] Test optional sign-in, Firestore save/load, and Trust Gate history with test accounts only.
- [x] Verify the App Check diagnostic and Firebase AI Logic monitoring from the public hostname; the current Hybrid request is not yet successful and has no source badge.
- [ ] Confirm security rules, app build, and Firebase Console project still agree.
- [ ] Record failures and fix or disclose them before submitting.

### 4.4 Custom domain and CI secrets

- [ ] Treat a custom domain as optional. Do not change DNS unless the domain owner has authorized it.
- [ ] If adding Firebase secrets to GitHub Actions, use least-privilege credentials and GitHub Environment protections.
- [ ] Prefer build-time public Firebase web config and App Check site key only; never expose service-account secrets.
- [ ] Verify deployment logs and workflow permissions before enabling automated production deploys.
- [ ] Keep preview deploys separated from production Hosting.

## 8. Phase 5 — Real demo video

### 5.1 Set up demonstration environments

- [ ] Profile A: desktop Chrome meeting Firebase AI Logic's current documented version and Prompt API requirements, with enough storage to download Gemini Nano.
- [ ] Profile B: an environment where on-device inference is unavailable, used to show cloud fallback only if it actually succeeds.
- [ ] Use test prompts with no personal, financial, or confidential data.
- [ ] Ensure the required App Check provider works on the public site in both profiles.
- [ ] Close unrelated tabs and disable noisy notifications; do not disable global browser privacy protections for a product claim.
- [ ] Record an unedited rehearsal and verify audio, text legibility, and model availability.

Firebase's [current hybrid web guide](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started) documents Firebase JS SDK 12.5.0+ and desktop Chrome 139+ for web on-device inference. Re-check this guide at recording time because support requirements can change.

### 5.2 Three-minute shot list

| Time | Visual | Narration and proof |
|---|---|---|
| 0:00–0:20 | Home page and input | Explain the problem: turn a rough idea into a buildable first brief. |
| 0:20–0:40 | Studio mode and privacy control | Show Local/Hybrid/Cloud choices and that cloud starts denied until consent. |
| 0:40–1:15 | On-device run, if supported | Show preparation only if it completes; submit a harmless prompt; wait for `on_device` source. |
| 1:15–1:45 | Hybrid run with consent | Show explicit consent, submit a new harmless prompt, and show the actual source reported by the SDK. |
| 1:45–2:05 | Cloud fallback, only if observed | Use the second profile; show the real successful cloud source, or remove this segment. |
| 2:05–2:35 | Local starter workspace | Create a template starter, edit a file, preview it, and export it. Explain this is separate from Gemini planning. |
| 2:35–2:50 | Trust Gate, optional | Show score factors and a hold/step-up scenario; state the signals are simulated. |
| 2:50–3:00 | Project close | Show public repo and live URL; summarize the privacy choice and current product boundary. |

### 5.3 Recording and review

- [ ] Capture the full screen at readable resolution with cursor visible where useful.
- [ ] Keep the run with actual source badges; do not edit a failed request into a successful one.
- [ ] Add captions or clear English narration per current event rules.
- [ ] Review the final duration; keep it under 3 minutes if that is required by the event.
- [ ] Remove private email addresses, auth data, debug tokens, API keys, personal notifications, and browser profile details.
- [ ] Check audio, captions, mobile readability, and the video URL from a signed-out browser.
- [ ] Publish Public or Unlisted only according to the event's current rules; do not claim video publication until the URL works.

## 9. Phase 6 — Devpost package

### 6.1 Verify event requirements

- [x] Open the official event page and confirm the submission deadline: November 30, 2026 at 2:00 p.m. Pacific Time (December 1 at 3:30 a.m. India time). Eligibility details still need the entrant's confirmation.
- [ ] Confirm team size, project start-date rules, required Firebase products, submission fields, judging criteria, and video visibility/length.
- [ ] Confirm the repo license and source visibility satisfy the rules.
- [ ] Avoid relying on copied deadlines or old search results.

### 6.2 Prepare submission fields

Use the draft in [`HACKATHON-SUBMISSION.md`](HACKATHON-SUBMISSION.md) as a starting point, then update every claim against live evidence.

- [ ] Project title and concise tagline.
- [ ] Problem, target user, and why the solution is useful.
- [ ] What changed during the event; identify actual Firebase products used.
- [ ] Technical architecture and privacy behavior.
- [ ] Public source repository and hosted demo link.
- [ ] Public/Unlisted video link, within the event's length constraints.
- [ ] One screenshot or short visual demonstrating the product.
- [ ] Known limitations: browser/device support, quotas, error conditions, local template boundaries, Trust Gate simulation.
- [ ] Confirm no placeholder URL, draft text, unsupported benchmark, or unobserved inference claim remains.

### 6.3 Submit only with owner approval

- [ ] Review the final entry in Devpost before submission.
- [ ] Verify the team/account, project title, source URL, live demo, video URL, and event category.
- [ ] Submit only when the owner has explicitly authorized the external submission action.
- [ ] Save the submission confirmation link and timestamp.
- [ ] Do not represent a draft as a completed submission.

## 10. Phase 7 — Final verification and closeout

- [ ] PR merged to `main`; main checks pass.
- [ ] Public repository is accessible without login and displays Apache-2.0 license.
- [ ] Hosted build corresponds to a recorded merge commit.
- [ ] Homepage, Studio, sitemap, robots, LLM index, and representative pages return expected responses.
- [ ] Firestore rules tests pass; cross-account access is denied.
- [ ] Consent-off network inspection shows no prompt sent to cloud.
- [ ] Successful local/cloud inference evidence is saved, or the unavailable path is clearly listed as not demonstrated.
- [ ] No fabricated inference source, model latency, Trust Gate identity proof, or production-code generation claim appears.
- [ ] Video is available under the required visibility and length.
- [ ] Devpost entry is submitted and confirmation saved.
- [ ] Billing plan, Firebase quotas, and App Check metrics are checked after demo activity.
- [ ] Update README, audit, and submission draft to match the shipped code and evidence.

## 11. Optional multi-platform stretch

Do this only after the web submission is complete and accepted scope permits it.

- [ ] Decide whether Android/iOS adds meaningful value to the project story.
- [ ] Use platform-specific Firebase AI Logic documentation and App Check providers.
- [ ] Implement mobile inference as a separate app with its own consent and data-flow review.
- [ ] Test on physical devices, including offline and unsupported model cases.
- [ ] Do not describe a web demo as a mobile app without a working mobile artifact.

## 12. Risk register

| Risk | Observable signal | Mitigation / decision |
|---|---|---|
| Gemini Nano download fails or device storage is insufficient | Device initialization error or browser reports unavailable model | Use cloud only after explicit consent; disclose that local mode was unavailable on this device. |
| App Check rejects the request | 403/permission error or missing token | Verify production provider, hostname, key pairing, and enforcement; do not turn enforcement off as a demo shortcut. |
| Model capacity or free quota is exhausted | 429 or provider capacity message | Stop retries until documented reset; do not enable billing without owner approval. |
| Cloud request happens before consent | Network panel contains prompt payload before opt-in | Treat as release blocker; fix router and add regression test. |
| Firestore rules reject valid app write | Emulator/live permission error | Reproduce in emulator and update code/rules together; never use broad allow rules as a shortcut. |
| Cross-user data exposure | Another test account can read project/history | Block release; fix owner path and rerun two-user tests. |
| Env values are missing or baked incorrectly | Firebase disabled or production request has wrong project/host | Verify built config metadata; rebuild with intended environment; never put private keys in Vite config. |
| Hosting and source branches diverge | Live SHA/release does not match reviewed code | Deploy only merged `main`; record commit and Hosting release identifier. |
| Search content overclaims ranking | Page repeats keywords, invents proof, or promises position | Keep content helpful, factual, and specific; rankings are not guaranteed. |
| Recording exceeds time or misses evidence | Video is too long or has no source badge | Rehearse the shot list; remove unverified fallback/local segments. |
| Trust Gate is mistaken for real fraud detection | Viewers infer bank integration or cryptographic verification | Label demo signals and limitations on screen and in Devpost copy. |
| Rust API is unintentionally exposed | Public endpoint accepts unauthenticated tasks | Keep it unexposed until authentication, rate limiting, durable storage, audit, and sandboxing exist. |

## 13. Effort estimate

This is a planning estimate, not a deadline promise.

- Core verification and any Firebase corrections: about 2–3 hours, plus waiting on model downloads or Console access.
- Manual smoke and privacy evidence: about 1–2 hours.
- Merge, deploy, and post-deploy checks: about 1 hour plus external CI/deployment time.
- Demo rehearsal, recording, captions, and review: about 2–3 hours.
- Devpost copy review and submission: about 1 hour.
- Optional polish: about 2–3 additional hours depending on chosen items.

**Estimated core effort:** roughly 7–9 hours. **With polish:** roughly 10–12 hours. External quotas, model availability, access approvals, and review delays are not included.

## 14. Final operating rule

Report what was actually built, tested, observed, deployed, recorded, and submitted as separate statuses. If an external dependency blocks a step, preserve the evidence and mark that step blocked or not demonstrated. Do not turn an implementation plan into a claim of completed Firebase, video, or Devpost work.
