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
  /** Hardware the model needs before it is offered for download. */
  requirements?: { requiresWebGpu?: boolean; minMemoryGb?: number };
  /** True when the model's chat template accepts enable_thinking=false (Qwen3). */
  thinkingToggle: boolean;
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
    "thinkingToggle": false,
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
    "thinkingToggle": true,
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
    "thinkingToggle": true,
    "requirements": {
      "requiresWebGpu": true,
      "minMemoryGb": 8
    },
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
  },
  {
    "id": "onnx-community/Qwen3.5-0.8B-ONNX",
    "revision": "8fe9dbe3fb39fe902e18df9be84b6a0ac77ae0f6",
    "label": "Qwen3.5 0.8B (q4, sharded)",
    "family": "Qwen3.5",
    "role": "Malayalam candidate (sharded ONNX weights)",
    "approxSizeMb": 637,
    "dtype": "q4",
    "license": "Apache-2.0",
    "licenseUrl": "https://huggingface.co/onnx-community/Qwen3.5-0.8B-ONNX/blob/8fe9dbe3fb39fe902e18df9be84b6a0ac77ae0f6/README.md",
    "contextTokens": 32768,
    "thinkingToggle": true,
    "files": [
      {
        "path": "onnx/decoder_model_merged_q4.onnx",
        "size": 876359,
        "sha256": "cfb338c5112e11e2a123d6d03d8870cd800883ee333ec0a25289482b609a16f8"
      },
      {
        "path": "onnx/decoder_model_merged_q4.onnx_data",
        "size": 485425152,
        "sha256": "fb38200610a2206aa4c10f4c5f41c08107e2b0b44968166943b3937a1eb11f84"
      },
      {
        "path": "onnx/embed_tokens_q4.onnx",
        "size": 857,
        "sha256": "8773dcf4858f855bfce13def4356ca17e0bc516a477154496b6ffb6dd6d084dc"
      },
      {
        "path": "onnx/embed_tokens_q4.onnx_data",
        "size": 162897920,
        "sha256": "9210b1d26eb14136d3522584d17da14cc5f4b82b6f5607e6d80d59424a8cbe99"
      },
      {
        "path": "config.json",
        "size": 2849,
        "sha256": "36fed6a902ccd06ef19a452bd5a0750bd88fe347d06ab75ef515615bac5b296d"
      },
      {
        "path": "generation_config.json",
        "size": 248,
        "sha256": "dc0cbe66543f310896469b7b1448af792f403293a1080baaf04d586c57b23e48"
      },
      {
        "path": "tokenizer.json",
        "size": 19226111,
        "sha256": "89da80cc6689bef4d90cc1028249436975ffb0814618f1d93c65310e05801a9b"
      },
      {
        "path": "tokenizer_config.json",
        "size": 10069,
        "sha256": "5dcac2c1306b11d1e18ec4c024a174bded2ca3178ce87b0aa590711696407f3d"
      }
    ]
  },
  {
    "id": "onnx-community/Qwen2.5-1.5B-Instruct",
    "revision": "d54957e3af1be04546436e874a60fe386041b244",
    "label": "Qwen2.5 1.5B Instruct (q4f16)",
    "family": "Qwen2.5",
    "role": "Malayalam quality candidate",
    "approxSizeMb": 1172,
    "dtype": "q4f16",
    "license": "Apache-2.0",
    "licenseUrl": "https://huggingface.co/onnx-community/Qwen2.5-1.5B-Instruct/blob/d54957e3af1be04546436e874a60fe386041b244/README.md",
    "contextTokens": 32768,
    "thinkingToggle": false,
    "files": [
      {
        "path": "onnx/model_q4f16.onnx",
        "size": 1221878940,
        "sha256": "19dec9f63488016185ba997d5e4492b5ac5b4f7ef1abb45243a91de958838dcd"
      },
      {
        "path": "config.json",
        "size": 809,
        "sha256": "215eb99c4955b0c42ea9f6e0980d922c228950c5dbc09bde6dc451fbba4d21f3"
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
