// Local ONNX model registry.
//
// Every model is pinned to an exact Hugging Face commit revision and every
// file the app downloads has a pinned SHA-256 hash and size. `verifyModelIntegrity`
// in onnxEngine.ts re-hashes the cached files and compares them with these
// values. Models are listed here only after checking the repository exists,
// is not gated, and carries an OSI licence; the role says what the model is
// being evaluated for — inclusion is not a quality claim.

export type OnnxModelFile = { path: string; size: number; sha256: string };

export type OnnxModelSpec = {
  id: string;
  /** Pinned Hugging Face commit revision. */
  revision: string;
  label: string;
  family: string;
  role: string;
  approxSizeMb: number;
  /** Weight file variant downloaded by Transformers.js (dtype option). */
  dtype: 'q4' | 'q4f16';
  license: string;
  licenseUrl: string;
  contextTokens: number;
  files: OnnxModelFile[];
};

export const ONNX_MODELS: OnnxModelSpec[] = [
  {
    "id": "onnx-community/Qwen2.5-0.5B-Instruct",
    "revision": "22942cb7d7ba4cc81bb4673549ca4d4614469b5e",
    "label": "Qwen2.5 0.5B Instruct (q4)",
    "family": "Qwen2.5",
    "role": "Lightweight baseline",
    "approxSizeMb": 756,
    "dtype": "q4",
    "license": "Apache-2.0",
    "licenseUrl": "https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct/blob/22942cb7d7ba4cc81bb4673549ca4d4614469b5e/README.md",
    "contextTokens": 32768,
    "files": [
      {
        "path": "onnx/model_q4.onnx",
        "size": 786156820,
        "sha256": "09235a3b1c135cd04ef570e5053b5c079e028078a2cc5f76ba6a251e91bf3296"
      },
      {
        "path": "config.json",
        "size": 678,
        "sha256": "777e01f0fbb3346eb229cb6fb278ed6533c1e4dcb9ebf4bed0f6e94ef17fa1b5"
      },
      {
        "path": "generation_config.json",
        "size": 242,
        "sha256": "f7e7ce458658b2d40d9eb213b91b77a8bf698845ab89360976722d7ac46928a3"
      },
      {
        "path": "tokenizer.json",
        "size": 7031673,
        "sha256": "a8506e7111b80c6d8635951a02eab0f4e1a8e4e5772da83846579e97b16f61bf"
      },
      {
        "path": "tokenizer_config.json",
        "size": 7849,
        "sha256": "6a14243f0ae04884e597b3f032c05e15de9f417318fdcac24ab4e2680e691430"
      }
    ]
  },
  {
    "id": "onnx-community/Qwen3-0.6B-ONNX",
    "revision": "79346d370dfae34801d26993fda9ae2372900fd0",
    "label": "Qwen3 0.6B (q4)",
    "family": "Qwen3",
    "role": "Compact multilingual candidate",
    "approxSizeMb": 885,
    "dtype": "q4",
    "license": "Apache-2.0",
    "licenseUrl": "https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX/blob/79346d370dfae34801d26993fda9ae2372900fd0/README.md",
    "contextTokens": 40960,
    "files": [
      {
        "path": "onnx/model_q4.onnx",
        "size": 919096585,
        "sha256": "d43d836fc5e240df9013733ccd214972c5d21bd9ec47e574e4f1e359cf90aed0"
      },
      {
        "path": "config.json",
        "size": 912,
        "sha256": "8a04114ba59cc42b47d804d35d1d5c61d746ae4634f41f796768c6e302d39b9e"
      },
      {
        "path": "generation_config.json",
        "size": 219,
        "sha256": "9e9e031ae8bca36eefcdcdd0b35d83c61baa01e31d68d5f5a961c9ca1a4b95bf"
      },
      {
        "path": "tokenizer.json",
        "size": 9117040,
        "sha256": "e7a95fce95bf5b0946d0ddb3f9d7caa030b7e850bbe92b0edb26bcf563e9f3d5"
      },
      {
        "path": "tokenizer_config.json",
        "size": 10369,
        "sha256": "7c5194eecfd95a4dcbd6b4b502af785d2541fd65a388d1cae7ad43693c67b802"
      }
    ]
  },
  {
    "id": "onnx-community/Qwen3-1.7B-ONNX",
    "revision": "3231b522c6e703b2f9b3cd8ea27426a1289a02f2",
    "label": "Qwen3 1.7B (q4f16)",
    "family": "Qwen3",
    "role": "Multilingual quality candidate",
    "approxSizeMb": 1360,
    "dtype": "q4f16",
    "license": "Apache-2.0",
    "licenseUrl": "https://huggingface.co/onnx-community/Qwen3-1.7B-ONNX/blob/3231b522c6e703b2f9b3cd8ea27426a1289a02f2/README.md",
    "contextTokens": 40960,
    "files": [
      {
        "path": "onnx/model_q4f16.onnx",
        "size": 1426069098,
        "sha256": "fb85b44defdf43ace50c7a4937127e889b9f8a0483eb87a6c4151a815c5da3b5"
      },
      {
        "path": "config.json",
        "size": 943,
        "sha256": "d443f9cfc878a105bd075083230394623e477574e47061784744534361214d00"
      },
      {
        "path": "generation_config.json",
        "size": 219,
        "sha256": "9e9e031ae8bca36eefcdcdd0b35d83c61baa01e31d68d5f5a961c9ca1a4b95bf"
      },
      {
        "path": "tokenizer.json",
        "size": 9117040,
        "sha256": "e7a95fce95bf5b0946d0ddb3f9d7caa030b7e850bbe92b0edb26bcf563e9f3d5"
      },
      {
        "path": "tokenizer_config.json",
        "size": 10369,
        "sha256": "7c5194eecfd95a4dcbd6b4b502af785d2541fd65a388d1cae7ad43693c67b802"
      }
    ]
  }
];

export const DEFAULT_ONNX_MODEL = 'onnx-community/Qwen2.5-0.5B-Instruct';

export function modelSpec(id: string): OnnxModelSpec | undefined {
  return ONNX_MODELS.find((model) => model.id === id);
}

/**
 * Chooses the best model among the ones already installed: the registry order
 * is the preference order (larger multilingual model first).
 */
export function preferredInstalledModel(installedIds: string[]): OnnxModelSpec | null {
  // Larger models rank higher (better multilingual quality); the baseline is the fallback.
  const installed = ONNX_MODELS.filter((model) => installedIds.includes(model.id));
  installed.sort((a, b) => b.approxSizeMb - a.approxSizeMb);
  return installed[0] ?? null;
}
