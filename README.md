# Xfree Studio

![Xfree Studio social preview: graphite and emerald circuit X](frontend/public/xfree-studio-og.png)

Xfree Studio is a privacy-explicit AI product architect for Web/Chrome. It turns a rough software idea into a structured MVP build brief, then lets you create, edit, preview, and export a starter locally. Firebase AI Logic powers the **Hybrid**, **Device**, and **Cloud** modes (`PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`, and `ONLY_IN_CLOUD`). Each cloud-eligible prompt requires fresh consent; after a successful response, the app displays the SDK-reported inference source and latency.

**Live app:** [xfree-studio.web.app](https://xfree-studio.web.app) · **Platform:** Web/Chrome · **License:** Apache-2.0

**#BuildHybridAI submission scope:** Web/Chrome. The side-panel extension is a local-draft companion that hands cloud inference off to the hosted app; it does not run Gemini Nano or Firebase AI Logic itself. Android and iOS are not part of the verified submission. This source package includes Capacitor Android/iOS WebView shells to generate mobile builds; they do not implement native Firebase AI Logic hybrid inference. See [Mobile build instructions](docs/MOBILE-BUILD.md). A consented Hybrid response has been observed using `in_cloud`; successful on-device Gemini Nano inference remains unverified.

[![CI](https://img.shields.io/github/actions/workflow/status/CodesbyFebin/Xfree-Studio/ci.yml?branch=main&label=CI)](https://github.com/CodesbyFebin/Xfree-Studio/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Live demo](https://img.shields.io/badge/demo-live-brightgreen)](https://xfree-studio.web.app)
[![Firebase AI Logic](https://img.shields.io/badge/Firebase-AI%20Logic-orange)](https://firebase.google.com/docs/ai-logic)

## What is verified

On deployed app source `668800d`, a consented Cloud-only request returned `in_cloud` in 3,353 ms. A consented Hybrid request in a browser where Gemini Nano was unavailable returned `in_cloud` in 3,130 ms on the same source. With consent off, Cloud was refused and the filtered Network panel showed no `firebasevertexai` request. Device and Hybrid consent-off traces showed local-only routing and no cloud fallback; those two Network requests were not separately captured. A synthetic restricted prompt (`password: x`) failed closed with consent enabled and zero matching requests in the filtered Network panel. Device-only successful inference remains unverified. See [the evidence record](docs/EVIDENCE.md) for the build mapping and limits.

The current Hosting build was deployed on 2026-11-30 from source commit `668800d`. It includes schema-guided AI starter generation, the Remote Config policy client, the Chrome side-panel companion handoff, and the refreshed Studio command HUD with live inference-source and latency status. The current build was verified with consented Cloud and Hybrid requests; the Network-panel guard checks belong to source `c08c904` (the same routing code, before the copy-only update). The Remote Config backend template is currently empty, so in-app defaults apply until its proposed parameters are reviewed and published.

The app requires fresh, explicit consent before each cloud-eligible prompt. Without consent, Cloud mode refuses the request. Hybrid prefers the device model; cloud fallback is allowed only with consent. Sensitive-pattern routing stays on-device. A result gets a source badge only when the SDK returns a successful response with a recognized inference source. Hybrid-to-cloud completion has been observed; successful on-device Gemini Nano inference has not.

## Network and local workspace boundaries

The Studio shell is an installable PWA. After the first online visit, a service worker caches the app shell (HTML, hashed JS/CSS, manifest and icons) in a versioned cache, so a cold reload of `/studio` works with no connection. Deterministic local starter generation, file editing, preview, and JSON export work offline. AI inference does not: a cloud request needs the network and fails while offline, and the app shows an offline notice. The service worker only intercepts same-origin GET requests and never caches Firebase AI Logic, Firestore, App Check or other cross-origin calls, `/v1/`, `/api/`, `/health`, or requests carrying an `Authorization` header. See [docs/PWA.md](docs/PWA.md).

## Firebase AI Logic at runtime

The web client initializes `getAI`, creates a model with `getGenerativeModel`, and calls `generateContent` in [`frontend/src/ai.ts`](frontend/src/ai.ts). Firebase App Check is required before the AI client initializes. A consent checkbox is reset after each prompt; changing modes does not count as consent. Remote Config supplies the cloud policy (cloud allowed or paused), the starter-generation switch, and a server-published model choice constrained by a client allowlist. The client is **fail-closed**: cloud AI starts closed and only opens after a successful fetch confirms `cloud_ai_enabled=true`; a failed or stale fetch closes it again, and the workspace shows the policy state with a Retry policy control. Configure its parameters by following [`docs/REMOTE-CONFIG.md`](docs/REMOTE-CONFIG.md) — with an empty template cloud AI stays closed by design.

![Illustrative Hybrid, Device, and Cloud inference routes](frontend/public/xfree-studio-inference-routing.png)

*Illustration of the available routing choices; it is not a runtime trace or evidence of on-device model availability.*

The workspace keeps deterministic local templates available and adds a separate Firebase AI Logic starter generator. The cloud response is schema-guided, restricted to a small static-file allowlist, size-checked, and rendered in a sandboxed iframe with a restrictive Content Security Policy. Review AI-generated code before use. The [Manifest V3 side-panel companion](extension/README.md) stores drafts locally and opens the hosted web app for App Check-protected cloud inference; the extension itself does not call Firebase.

Optional Firebase Authentication and Cloud Firestore provide signed-in, owner-scoped project sync. Remote Config is called at startup and supplies client policy/model values; the current published template is empty, so the fail-closed defaults are active and cloud AI stays closed until the parameters are published. Firestore rules restrict records to their owner and validate the data shape and size. The Know Your Agent screen is a deterministic concept demo: its sample factors do not verify a live agent or authorize financial actions. It can issue a signed (ES256) trust receipt for the evaluation and verify it independently — signature, policy recomputation, expiry and replay checks — with the issuer key generated in the browser and self-signed. Generated starters pass an export review: blocking patterns stop the export, and warnings (including any service worker) need explicit approval bound to the exact file content. Projects can also be sealed in an encrypted local vault (AES-256-GCM, PBKDF2-SHA-256, optional expiry). See [docs/RC1-SECURITY.md](docs/RC1-SECURITY.md). App Check attests the app request context; it does not identify an agent.

## Run locally

Requires Node.js 22+. Firebase configuration is optional for the static workspace; AI calls need the public web app configuration and App Check configuration described in [Firebase setup](docs/FIREBASE-SETUP.md).

```bash
cd frontend
npm ci
npm run lint
npm test
npm run build
npm run dev
```

`npm test` runs the unit tests and Firestore Emulator rules tests. The unit tests cover privacy routing and error classification. The emulator suite checks signed-out and cross-account denial, immutable owner and creation time, invalid payloads, and byte-bounded project files.

## Local inference history

Successful build briefs can be reopened from the History panel. The app stores the prompt, response, inference source, latency, and trace in this browser's local storage; it does not sync that history to Firebase. Clearing browser storage removes it.

## Project boundaries

- The AI produces a written project brief. The starter builder uses local templates; it does not claim that Gemini generated or ran those files.
- On-device Gemini Nano was not demonstrated. After one online visit the app shell cold-loads offline from the service-worker cache, and local starter actions keep working; AI inference still needs a connection. Tests with `gemini-3.8-flash` timed out, so the current default is `gemini-3.5-flash-lite`; free-tier quotas apply. Device inference also depends on supported desktop Chrome, browser settings, and a locally available model. See [the Firebase hybrid web guide](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started).
- The separate `backend/` Rust workspace and `deploy/` files are experimental, are not called by the Firebase AI Logic path, and are not part of the Web/Chrome demo.
- Search metadata and prerendered pages improve crawlability but do not guarantee rankings.

## Hackathon materials

- [Submission record and demo details](docs/HACKATHON-SUBMISSION.md)
- [Evidence matrix and known gaps](docs/EVIDENCE.md)
- [Repository audit](AUDIT.md)
- [Firebase setup](docs/FIREBASE-SETUP.md)
- [Submitted #BuildHybridAI project](https://devpost.com/software/xfree-studio-privacy-explicit-ai-build-briefs)
- [Public demo video](https://youtu.be/tjGrozFcwf4)

## FAQ

**Does Xfree Studio always run Gemini Nano?** No. Hybrid mode prefers Gemini Nano when available and Firebase AI Logic reports which source answered. Cloud fallback requires per-prompt consent. Successful on-device Gemini Nano inference has not yet been verified for this project.

**Does the app load offline?** After the first online visit, yes for the app shell and the local workspace. A service worker caches the shell in a versioned cache, so a cold reload works with no connection and an update prompt appears when a new build is available. AI inference is not available offline. The very first visit still needs a network connection.

**Where is inference history stored?** In the current browser's local storage. It is not sent to Firebase or synced across devices.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, quality commands, and pull request guidance. Please use the [issue templates](https://github.com/CodesbyFebin/Xfree-Studio/issues/new/choose) to report bugs or suggest features.

The public [GitHub repository](https://github.com/CodesbyFebin/Xfree-Studio) contains the Apache-2.0 license. The #BuildHybridAI project has been submitted on Devpost; the linked 24-second video demonstrates the verified Cloud inference path only. Gemini Nano on-device inference remains unverified.
