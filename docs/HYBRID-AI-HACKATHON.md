# Hybrid AI demo status

## What this branch implements

XFree Studio uses Firebase AI Logic for written project build briefs. The user can choose Hybrid, On-device only, or Cloud only. The privacy router treats prompts as `LOCAL_ONLY` by default. A prompt must be explicitly marked public before a cloud request or cloud fallback is allowed; secret-like and restricted input remains local-only. Successful responses display the inference source reported by the SDK and a routing trace. Failures remain visible as failures.

The Projects workspace separately creates a small static starter from local templates. Its files can be edited, saved in browser storage, exported, previewed in a sandboxed iframe, and optionally synced to the signed-in user's Firestore collection.

Know Your Agent is a separate deterministic concept demo. It shows explainable signals and recommendations but does not connect to a bank, verify real agent identity, or authorize a real transaction.

## Not implemented

This repository does not implement AI code review, selected-file upload for review, automatic code changes, a production autonomous coding agent, or automated execution of generated code. Build-brief latency is a client-observed trace value; there is no code-review latency measurement. The Rust API is a separate development/demo service and is not part of the browser AI workflow.

Do not use this document as a code-review demo script. Use [`HACKATHON-SUBMISSION.md`](HACKATHON-SUBMISSION.md) as a draft for the build-brief demo, and update it using observed behavior before submission.

## Privacy and verification notes

- Consent-off requests are routed as local-only. Verify this with browser network inspection before recording or claiming it.
- Hybrid mode may use Firebase AI Logic cloud only after consent. Device-only mode does not fall back to cloud.
- App Check protects configured AI Logic requests. It does not make a cloud request local, prove agent identity, or guarantee a request succeeds.
- Repository checks cannot establish that Firebase Console settings, hosted configuration, provider/model availability, device support, or quotas are correct.
- Project-owner notes report prior provider capacity failures and an exhausted free-tier quota. Re-test only when the quota is available; do not imply a successful live inference without a successful response and source badge.
- Do not send secrets or sensitive personal information in prompts.
