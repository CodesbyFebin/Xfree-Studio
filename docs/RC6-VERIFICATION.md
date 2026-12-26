# RC6 — Adaptive local AI, Malayalam qualification, release verification

RC6 turns the single ONNX model into a pinned, multi-model local engine with
streaming, cancellation and integrity checks, and runs the release artifact
pipeline in verification mode on the PR. Numbers below come from the CI
artifacts of the head commit.

## Model registry (pinned)

`frontend/src/onnxModels.ts` — every model is pinned to a Hugging Face commit
revision, and every downloaded file has a pinned SHA-256 and size. All three
are Apache-2.0 and not gated.

| Model | Weights | Size | Role |
| --- | --- | --- | --- |
| Qwen3 1.7B (q4f16) | `onnx/model_q4f16.onnx` | ≈1.36 GB | Multilingual quality candidate |
| Qwen3 0.6B (q4) | `onnx/model_q4.onnx` | ≈885 MB | Compact multilingual candidate |
| Qwen2.5 0.5B Instruct (q4) | `onnx/model_q4.onnx` | ≈756 MB | Lightweight baseline |

`verifyModelIntegrity()` re-hashes the cached files with Web Crypto and
compares them with the pinned values; the download button verifies right after
install (CI: "model installed and integrity-verified in 16–22 s").
The download is still explicit — nothing is fetched until the user clicks.

## Benchmarks (ubuntu-latest, headless Chrome, WASM CPU backend, 2-core runner)

Held-out prompts: English recipe-app brief, Malayalam notes-app brief, and an
English habit-tracker prompt with the browser set offline.

**Qwen2.5 0.5B Instruct** (baseline, CI job `onnx-benchmark`)

| Prompt | Language | Latency | First token | Tokens | Tok/s | Memory | Malayalam chars |
| --- | --- | --- | --- | --- | --- | --- | --- |
| English | en | 71.4 s | 3.5 s | 126 | 1.76 | 864 MB | 0 |
| Malayalam | ml | 70.6 s | 3.4 s | 122 | 1.73 | — | **0** |
| English, offline | en | 69.2 s | 2.7 s | 133 | 1.92 | — | 0 |

**Qwen3 0.6B** (qualification matrix job)

| Prompt | Language | Latency | First token | Tokens | Tok/s | Memory | Malayalam chars |
| --- | --- | --- | --- | --- | --- | --- | --- |
| English | en | 61.3 s | 2.2 s | 134 | 2.19 | 475 MB | 0 |
| Malayalam | ml | 64.1 s | 4.1 s | 127 | 1.98 | — | **0** |

**Qwen3 1.7B (q4f16)** — session creation failed on the CPU runner
("Can't create a session", 1.4 GB weights). The q4 weights (2.1 GB) had
already failed with Chrome's 2 GB ArrayBuffer limit. Not qualified.

### Malayalam result

The router detects Malayalam and sends the answer-language instruction
(`language: ml` in the trace for both models). Neither 0.5B nor 0.6B answers in
Malayalam: the sampled text has **0 Malayalam characters** — the 0.5B answers
in English, the 0.6B answers in English inside a `<think>` block. Malayalam
*routing* is verified; Malayalam *generation* is **not achieved** with the
models that run on the runner. The 1.7B candidate could not be loaded there.

### Other observations

- Streaming: `streamSamples 2` for each prompt — the DOM response updated
  incrementally, but WASM inference blocks the main thread between tokens, so
  updates are coarse on the CPU backend.
- Cloud requests during local prompts: **0** in every run (the benchmark
  asserts this on every recorded request).
- Offline prompt: answered from the cached model with the browser offline.
- Integrity: verified after every install in the passing runs.
- WebGPU: the runner has no adapter (`Failed to create WebGPU Context
  Provider`); the router falls back to WASM. **WebGPU acceleration is not
  verified.**

## Release pipeline in verification mode

`.github/workflows/release.yml` now also runs on a PR that changes it. On
2026-12-26 the `Release` workflow ran on PR #49: build → CycloneDX SBOM →
dist zip → SHA256SUMS → `actions/attest-build-provenance` → artifact upload,
**without** creating a release. Artifact `release-artifacts` (27.7 MB) was
uploaded; no tag, no GitHub release. The same steps run locally: CycloneDX 1.7
SBOM with 432 components, dist zip 27.8 MB, checksums written.

## What was implemented in code

- `onnxModels.ts`: registry with revision, dtype, file hashes/sizes, licence,
  role; `preferredInstalledModel` picks the largest installed model.
- `onnxEngine.ts`: pinned revision passed to Transformers.js, dtype from the
  registry, `verifyModelIntegrity`, streaming via `TextStreamer`, cancellation
  via an abort stopping-criterion (`AbortSignal`), warm pipeline cache with
  `disposeOnnxPipeline`, context budget (idea capped at 1500 chars) and a token
  budget per device (WebGPU 256 / WASM 160).
- Router order: Prompt API *available* → ONNX WebGPU → ONNX WASM → Prompt API
  *downloadable* → Firebase on-device. An installed model wins over a browser
  model that still needs a download.
- Studio panel: model select, download with progress, Verify integrity,
  Delete, Cancel button, streamed response text.
- Trace records `metrics: { firstTokenMs, tokens, device }`.

## Still open

- Malayalam generation with a model that runs in this environment.
- WebGPU acceleration (needs a GPU runner).
- Interrupted-download recovery: the deleted-file recovery check was removed
  from the benchmark after it left the page in a state where the model was not
  detected; transformers.js caches files individually, so a partial cache is
  re-fetched on the next install, but that path is not covered by a passing
  test.
- Firebase cloud inference, preview deployment and live smoke test (no
  credentials).
- The 1.7B model on a WebGPU / higher-memory runner.
