# Firebase Remote Config

The web client has safe in-app defaults and fetches Remote Config at startup. If the service is unavailable, the app continues with these defaults. Parameters are public client values; never put credentials or provider keys in Remote Config.

| Parameter | Default | Effect |
| --- | --- | --- |
| `cloud_ai_enabled` | `true` | UX kill switch. When false, Cloud requests are blocked and Hybrid (labeled “Auto” in the live selector) is forced to On-device only. This is not a security boundary; keep Firebase AI Logic App Check enforcement enabled. |
| `starter_generation_enabled` | `true` | Enables or hides Firebase AI Logic starter generation at runtime. |
| `cloud_model` | `gemini-3.5-flash-lite` | Selected model. Client only accepts `gemini-3.5-flash-lite` or `gemini-3.8-flash`; any other value falls back to the default. |

## Console setup

In Firebase Console → Remote Config, publish the three parameters above with the listed value types (booleans for the first two, string for the model). Publishing a template changes app behavior, so review the values and target conditions before publishing. No provider secrets belong in the template. The app fetches at startup and uses the SDK cache and defaults when offline.

Remote Config can disable the client experience but cannot protect a backend by itself because client values are inspectable and modifiable. App Check enforcement at Firebase AI Logic is the server-side boundary. Firestore persistence remains protected by Firebase Authentication and the owner checks in `firestore.rules`.
