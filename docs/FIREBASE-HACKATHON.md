# #BuildHybridAI 2026 — Xfree Studio

XFree Studio is a web build-brief workspace using Firebase AI Logic. The privacy router defaults prompts to `LOCAL_ONLY`. Explicit PUBLIC consent is required before Hybrid cloud fallback or Cloud-only inference; sensitive-pattern detection can keep a prompt local-only. Successful responses display the SDK-reported `inferenceSource`.

## Before recording the demo

1. Follow [Firebase setup](FIREBASE-SETUP.md) to verify the Web app, Firebase AI Logic, App Check, Auth, and Firestore in the intended project.
2. Use desktop Chrome 139+ with the Prompt API available. Prepare the model before recording an on-device response; recheck Firebase's current [hybrid web guide](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started).
3. Inspect the network panel with consent off and confirm no prompt is sent to cloud.
4. Use a second environment without a local model only to show cloud fallback if consent is enabled and a successful response reports the cloud source.
5. Use the [submission draft and demo outline](HACKATHON-SUBMISSION.md), updating it to match observed behavior. The event requires a public repository with an open-source license, hosted demo URL, and an English public YouTube demo video no longer than three minutes; verify the official event rules before submitting.

The Rust agent API remains a separate development-only surface and is not used by this AI Logic feature. Do not expose it to untrusted users.
