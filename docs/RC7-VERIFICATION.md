# RC7 — Stability, Malayalam qualification, release freeze

RC7 moves ONNX inference into a Web Worker, makes model installation
transactional with recovery, adds reasoning-safe output handling, hardware
eligibility and a tokenizer-aware context budget, and runs the recovery
scenarios in CI. Numbers are from the CI artifacts of head `97c1ccd`.

## What changed

| Area | Change |
| --- | --- |
| Inference worker | `onnxWorker.ts`: Transformers.js pipeline runs in a Web Worker (install / generate / abort / dispose); the UI thread only sends messages |
| Streaming & cancel | `TextStreamer` posts every token chunk to the page; `AbortSignal` sets an abort stopping-criterion; one pipeline per model (a device switch disposes the old session) |
| Transactional install | in-progress flag → download → SHA-256 verify every pinned file → complete; any failure removes the partial cache |
| Recovery | `recoverInterruptedInstalls()` cleans a stale in-progress flag + partial cache at startup; a damaged cache (missing pinned file) shows the model as not installed and re-installs |
| Context budget | tokenizer-aware: the idea is shortened until the chat-templated prompt fits 3072 tokens (was a character cap) |
| Reasoning output | `enable_thinking=false` passed to Qwen3 templates + `stripReasoning()` removes `<think>` blocks; reasoning-only answers are rejected |
| Eligibility | a model that needs WebGPU + 8 GB is not offered for download on a device that cannot run it |
| Device choice | Auto (WebGPU when a real, non-fallback adapter exists) or WASM CPU; a software WebGPU adapter is skipped for generation |
| Registry | new candidate: Qwen3.5 0.8B (q4, sharded `.onnx_data` weights, 637 MB, Apache-2.0) |

## Verified in CI (head `97c1ccd`)

### Baseline benchmark (Qwen2.5 0.5B Instruct, WASM CPU)

| Prompt | Latency | TTFT | Tokens | Tok/s | Max main-thread gap | Stream samples |
| --- | --- | --- | --- | --- | --- | --- |
| English | 75.1 s | 2.5 s | 126 | 1.68 | **104 ms** | 126 |
| Malayalam | 79.6 s | 3.5 s | 122 | 1.53 | 123 ms | 123 |
| English, offline | 75.0 s | 3.1 s | 133 | 1.77 | 104 ms | 133 |

- Interrupted-install cleanup: **pass** (stale flag cleared, partial cache entry removed).
- Damaged-cache recovery: **pass** (deleted config.json entries → reload shows the model as not installed → re-install → integrity verified).
- Model install + integrity verification: pass.
- Cloud requests during local prompts: 0.
- Main-thread gap before RC7 (main-thread inference) was tens of seconds; now 104–123 ms — the UI stays responsive.

### Qualification matrix (real runs on ubuntu-latest, headless Chrome)

| Model | Result |
| --- | --- |
| Qwen2.5 0.5B Instruct (q4) | pass — English + Malayalam prompt, 0 Malayalam chars |
| Qwen3 0.6B (q4) | pass — install 110 s, English 119.0 s (TTFT 4.5 s, 0.98 tok/s, 116 tokens, gap 142 ms), Malayalam prompt 93.6 s (0 Malayalam chars). **No `<think>` blocks** with the thinking toggle; clean English brief |
| Qwen3.5 0.8B (q4, sharded) | failed — page context destroyed during load; not qualified |
| Qwen3 1.7B (q4f16) | failed — "Can't create a session" (memory) on the CPU runner; registry marks it as requiring WebGPU + 8 GB |

### WebGPU

With SwiftShader flags the headless runner exposes a WebGPU adapter. A WebGPU
session was created and generated 2 tokens (first token at ~98 s) before the
60 s deadline aborted it — so WebGPU execution **works on the software
adapter but is impractically slow**. The router now skips fallback adapters
for generation and the benchmark selects the WASM device for prompts.
WebGPU acceleration on real GPU hardware remains **unverified**.

## Malayalam

Still **not achieved**. Three runnable models (Qwen2.5 0.5B, Qwen3 0.6B with
thinking off, and the same prompts) answer the Malayalam prompt in English
(0 Malayalam characters). Routing is verified (`language: ml`). The Qwen3.5
0.8B candidate could not be loaded in CI. The 85% Malayalam quality target is
not met.

## Release pipeline

`release.yml` ran again in verification mode on PR #49 (SBOM, dist zip,
SHA256SUMS, provenance attestation, artifact upload; no tag, no release).
Unchanged from RC6.

## Still open (explicitly disabled or experimental)

- Malayalam generation with a model that runs in the available environment.
- Real-GPU WebGPU acceleration.
- Qwen3.5 0.8B and Qwen3 1.7B qualification.
- Firebase preview deployment, real cloud inference and live hosting smoke
  test (need authorized credentials).
- The 1.7B model stays in the registry behind its hardware requirement.
