# RC8 — Malayalam attempt, restart persistence check

RC8 is a small follow-up to RC7 on the same branch. Numbers are from the CI
artifacts of head `d9d0b52`.

## Changes

- `language.ts`: non-English instructions now repeat the instruction in the
  target script (Malayalam, Hindi) so small models follow it better.
- `e2e/onnx-benchmark.mjs`: the browser uses a persistent profile; after the
  prompts it is closed, relaunched with the same profile, set offline and asked
  one more prompt (service worker + cached model must survive a restart).

## Results (head `d9d0b52`)

### Malayalam

| Model | Malayalam prompt result |
| --- | --- |
| Qwen2.5 0.5B Instruct | 14 tokens, 99 Malayalam characters — the model now answers in Malayalam script, but the text is incoherent (it repeats the instruction) |
| Qwen3 0.6B (thinking off) | 0 Malayalam characters — still answers in English |
| Qwen3.5 0.8B | failed to load (unchanged from RC7) |
| Qwen3 1.7B | "Can't create a session" (unchanged from RC7) |

So the script barrier was crossed with the smallest model, but the quality
target (85% on a held-out evaluation) is not met and no evaluation harness
exists yet to measure it.

### Baseline benchmark (Qwen2.5 0.5B, WASM CPU)

| Prompt | Latency | TTFT | Tokens | Tok/s | Max main-thread gap |
| --- | --- | --- | --- | --- | --- |
| English | 89.2 s | 3.4 s | 126 | 1.41 | 182 ms |
| Malayalam | 88.9 s | 10.3 s | 14 | 0.16 | 107 ms |
| English, offline | 89.2 s | 3.8 s | 133 | 1.49 | 113 ms |

Interrupted-install cleanup, damaged-cache recovery and install integrity
passed again.

### Open defect — restart persistence

The new restart check **failed**: after the browser restart the page loaded
from the service worker, but the prompt went to the Firebase on-device path and
failed with "Failed to fetch" while offline — the cached ONNX model was not
selected. The cause is not yet identified; this is a real defect the check
caught. The `Verify` job on `d9d0b52` is red because of it.

## Still open

- Restart-persistence defect above.
- Malayalam quality (incoherent output from the 0.5B model; other candidates
  still fail to load).
- Qwen3.5 0.8B and Qwen3 1.7B loading.
- Real-GPU WebGPU, Firebase deployment, live smoke tests (credentials).
