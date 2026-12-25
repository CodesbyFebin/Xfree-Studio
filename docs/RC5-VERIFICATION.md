# RC5 — Real integration qualification

This page records the RC5 gates, what ran on GitHub Actions runners, and what
is still open. Numbers come from CI artifacts on the run for the head commit.

## Gates resolved in RC5

| Gate | Status | Evidence |
| --- | --- | --- |
| Real authenticated Rust HTTP endpoints | **done** | `rust-http` job: 10/10 checks against the compiled server (see list below) |
| Android APK | **done** | `android` job: `gradlew assembleDebug` succeeded, artifact `xfree-studio-debug-apk` (36.8 MB, debug, unsigned) |
| iOS simulator target | see below | `ios` job: `xcodebuild` for the simulator, unsigned (deployment target raised to iOS 16 for Capacitor 9) |
| Real ONNX WASM local inference | **done** | `onnx-benchmark` job: model installed, three prompts answered on-device |
| Offline inference after model installation | **done** | third prompt ran with the browser set offline |
| Malayalam inference | **routing verified, output not achieved** | prompt detected as `ml`, instruction sent, on-device answer — but in English |
| Cross-browser, accessibility, performance | kept | unchanged from RC4 |
| SBOM / checksums / provenance | workflow ready, not executed | `release.yml` runs on a `v*` tag; not triggered here |
| Dependency PRs | superseded | RC3.1 applied all seven Dependabot bumps |

### Rust HTTP integration (`backend/scripts/http-integration.mjs`)

10/10 checks passed on the runner against the real binary:

1. the server refuses to start without `XFREE_API_TOKEN`;
2. `GET /health` is open;
3. a protected route rejects a missing, unknown or malformed token (401);
4. the current token and the rotated previous token are both accepted;
5. `POST /v1/tasks` runs a read-only tool and returns a completed task;
6. `GET /v1/tasks/{id}` returns the task, unknown id is 404;
7. an unknown tool (404) and unknown agent (400) are rejected;
8. `/experimental/mcp` requires the token, `/experimental/a2a` answers 501;
9. the per-token rate limit answers 429 with `Retry-After: 60` after the 120-request budget, and the other token keeps its own budget;
10. the audit log records requests with a 16-hex token id and never the raw token.

### ONNX local inference benchmark (Transformers.js, ONNX Runtime Web, WASM CPU)

Model: `onnx-community/Qwen2.5-0.5B-Instruct` (q4, Apache-2.0), downloaded
through the app's own Download button into the `transformers-cache` Cache API
(5 files). Runner: ubuntu-latest, headless Chrome, no GPU (WASM backend; the
benchmark serves COOP/COEP so ONNX Runtime can use threads).

| Prompt | Language | Latency | Words | Source |
| --- | --- | --- | --- | --- |
| English held-out | `en` | 51.4 s | 126 | on_device |
| Malayalam held-out | `ml` | 49.5 s | 122 | on_device |
| English, browser offline | `en` | 48.7 s | 125 | on_device |

Model install + warm-up: 17.4 s. Offline prompt ran with the model served
from the Cache API and no network.

**Malayalam finding.** The router detected Malayalam and sent the
answer-language instruction, and the response came from the local model — but
the 0.5B model answered in English (0 Malayalam characters in the sampled
text). Malayalam *routing* is verified end-to-end; Malayalam *generation* is
not achieved with this model. A larger multilingual model would be needed;
that has not been tested here.

### Android / iOS

- Android: Capacitor 9 sync + `assembleDebug` on ubuntu-latest with JDK 21 and
  Node 24. The generated Cordova plugins project references
  `cdvPluginPostBuildExtras`, which the CLI only writes when Cordova plugins
  exist; the workflow adds the empty definition before Gradle runs.
- iOS: the project was created with the Capacitor 8 template (deployment
  target 15.0) while Capacitor 9 requires iOS 16; the deployment target was
  raised to 16.0 and `Package.swift` to `.iOS(.v16)`.

## Still open

- **Live Firebase cloud inference and a preview deployment** — needs Firebase
  project credentials and App Check; not available here.
- **Live hosting smoke test** — no deploy credentials; the host is not
  reachable from the sandbox.
- **Release artifacts execution** — the release workflow (SBOM, checksums,
  provenance) runs on a `v*` tag; no tag was pushed.
- **A multilingual model that actually answers in Malayalam.**

## CI jobs added in RC5

`rust-http`, `android`, `ios`, `onnx-benchmark` (see `.github/workflows/ci.yml`).
