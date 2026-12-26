# RC8 — Malayalam attempt, restart persistence, model qualification

RC8 is a small follow-up to RC7 on the same branch. Numbers are from the CI
artifacts of head `d8bf54c` (code `13fc43f` for the restart fix).

## Changes

- `language.ts`: non-English instructions are repeated in the target script
  (Malayalam, Hindi) so small models follow them better.
- `onnxEngine.ts`: after a verified install the cached pinned copies of the
  small metadata files are mirrored under the `resolve/main/...` URL.
  Transformers.js looks up `tokenizer_config.json` / `config.json` without the
  pinned revision; offline after a browser restart that request failed with
  "Failed to fetch" and the pipeline never started (the RC7 defect).
- `e2e/onnx-benchmark.mjs`: persistent browser profile; after the prompts the
  browser is closed, relaunched with the same profile, set offline and asked
  one more prompt.
- Registry: Qwen2.5 1.5B Instruct (q4f16, 1.17 GB) added as a Malayalam
  quality candidate (pinned revision + SHA-256).

## Verified on head `13fc43f` (Verify: 8/8 jobs green)

| Check | Result |
| --- | --- |
| Interrupted-install cleanup | pass |
| Damaged-cache recovery | pass |
| Install + SHA-256 integrity | pass |
| **English prompt after browser restart, offline** | **pass** — 82.3 s, TTFT 3.7 s, 126 tokens, 1.53 tok/s, gap 106 ms, 127 stream samples |
| English | 82.1 s, TTFT 3.1 s, 126 tokens, 1.54 tok/s, gap 104 ms |
| Malayalam prompt | 81.3 s, 14 tokens, 99 Malayalam characters, gap 104 ms |
| English, offline | 84.2 s, TTFT 3.5 s, 133 tokens, 1.58 tok/s, gap 105 ms |

## Malayalam

| Model | Malayalam prompt result |
| --- | --- |
| Qwen2.5 0.5B Instruct | answers in Malayalam script (99 characters) but the text is incoherent — it repeats the instruction |
| Qwen3 0.6B (thinking off) | 0 Malayalam characters — answers in English |
| Qwen2.5 1.5B Instruct (q4f16) | "Can't create a session" — memory limit on the 7 GB CPU runner |
| Qwen3 1.7B (q4f16) | "Can't create a session" — memory limit |
| Qwen3.5 0.8B (q4, sharded) | installs and verifies (114 s) but the session fails: `GatherBlockQuantized` is not implemented by the WASM execution provider (the q4 embeddings need WebGPU) |

Script barrier crossed with the 0.5B model; coherent Malayalam and the 85%
held-out target are not achieved. No evaluation harness exists to score it.

## Open

- Malayalam quality with a model that loads in this environment.
- Qwen2.5 1.5B / Qwen3 1.7B memory limit; Qwen3.5 0.8B needs a WebGPU EP.
- Real-GPU WebGPU, Firebase deployment and live smoke tests (credentials).
