# Firebase Remote Config

The web client is **fail-closed**: cloud AI starts closed and only opens after a successful Remote Config fetch confirms the policy. If the service is unavailable, the template is empty, or the confirmation is older than 12 hours, the client closes cloud AI again and Hybrid cannot fall back to the cloud. Parameters are public client values; never put credentials or provider keys in Remote Config.

| Parameter | Default (closed) | Effect |
| --- | --- | --- |
| `cloud_ai_enabled` | `false` | Cloud policy. Only `true` from a confirmed fetch opens Cloud mode and Hybrid cloud fallback. When false (or unconfirmed), Cloud requests are blocked and Hybrid (“Auto” in the live selector) is forced to On-device only. This is a UX boundary, not a security boundary; keep Firebase AI Logic App Check enforcement enabled. |
| `starter_generation_enabled` | `true` | Enables or hides Firebase AI Logic starter generation at runtime. |
| `cloud_model` | `gemini-3.5-flash-lite` | Selected model. Client only accepts `gemini-3.5-flash-lite` or `gemini-3.8-flash`; any other value falls back to the default. |

## Fail-closed behaviour and recovery

- `frontend/src/policy.ts` holds the pure policy evaluation: no confirmed fetch, or a confirmation older than `POLICY_MAX_AGE_MS` (12 h), returns the closed policy.
- `frontend/src/remoteConfig.ts` fetches at startup and publishes the result to subscribers. A failed fetch clears the confirmation.
- The workspace shows a policy strip ("Cloud policy: closed — …") with a **Retry policy** button. That button calls `refreshRemotePolicy()` and is the explicit recovery path.
- With an empty published template the client stays closed: publish the three parameters to open cloud AI.

## Console setup

In Firebase Console → Remote Config, publish the three parameters above with the listed value types (booleans for the first two, string for the model). Publishing a template changes app behavior, so review the values and target conditions before publishing. No provider secrets belong in the template. The app fetches at startup and uses the SDK cache and defaults when offline.

Remote Config can disable the client experience but cannot protect a backend by itself because client values are inspectable and modifiable. App Check enforcement at Firebase AI Logic is the server-side boundary. Firestore persistence remains protected by Firebase Authentication and the owner checks in `firestore.rules`.
