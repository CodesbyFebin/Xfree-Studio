// ONNX local inference (Transformers.js + ONNX Runtime Web).
//
// This is the third local engine: a real downloadable model that runs in the
// browser on WebGPU (when the browser exposes it) or on the WASM CPU backend.
// It is loaded lazily — nothing from the runtime is part of the initial
// bundle until a model is installed.
//
// Lifecycle:
//   - the model is NOT downloaded until the user clicks the explicit download
//     button (installModel);
//   - Transformers.js stores model files in the Cache API
//     ("transformers-cache"), so a second visit and offline use read from the
//     cache instead of the network;
//   - the ONNX Runtime WASM files are served from /ort/ (copied from the npm
//     package at build time) so no third-party CDN is contacted;
//   - `modelInstalled()` reports whether the model files are in the cache.
//
// The model runs entirely in this browser tab. No prompt text leaves the
// device on this path.

export type OnnxModelSpec = {
  id: string;
  label: string;
  approxSizeMb: number;
  languages: string;
  license: string;
};

export const ONNX_MODELS: OnnxModelSpec[] = [
  {
    id: 'onnx-community/Qwen2.5-0.5B-Instruct',
    label: 'Qwen2.5 0.5B Instruct (q4)',
    approxSizeMb: 400,
    languages: 'English + multilingual (incl. Malayalam)',
    license: 'Apache-2.0',
  },
];

export const DEFAULT_ONNX_MODEL = ONNX_MODELS[0].id;
export const ONNX_CACHE_NAME = 'transformers-cache';

export type OnnxDevice = 'webgpu' | 'wasm';

export type OnnxCapability = { wasm: boolean; webgpu: boolean; threads: boolean };

export function onnxCapability(scope: unknown = globalThis): OnnxCapability {
  const global = scope as { WebAssembly?: unknown; navigator?: { gpu?: unknown; hardwareConcurrency?: number }; crossOriginIsolated?: boolean };
  const wasm = typeof global.WebAssembly === 'object' && global.WebAssembly !== null;
  const webgpu = Boolean(global.navigator?.gpu);
  const threads = Boolean(global.crossOriginIsolated) && (global.navigator?.hardwareConcurrency ?? 0) > 1;
  return { wasm, webgpu, threads };
}

/** Chooses the execution device: WebGPU when the browser exposes it, else WASM. */
export function preferredOnnxDevice(capability: OnnxCapability): OnnxDevice | null {
  if (!capability.wasm) return null;
  return capability.webgpu ? 'webgpu' : 'wasm';
}

/**
 * Resolves the device by asking for a real WebGPU adapter. A browser can
 * expose `navigator.gpu` and still fail to create an adapter (headless, no
 * GPU, blocklisted driver); in that case WASM is used.
 */
export async function resolveOnnxDevice(scope: unknown = globalThis): Promise<OnnxDevice | null> {
  const capability = onnxCapability(scope);
  if (!capability.wasm) return null;
  if (capability.webgpu) {
    try {
      const gpu = (scope as { navigator?: { gpu?: { requestAdapter?: () => Promise<unknown | null> } } }).navigator?.gpu;
      const adapter = await gpu?.requestAdapter?.();
      if (adapter) return 'webgpu';
    } catch { /* fall through to WASM */ }
  }
  return 'wasm';
}

type ProgressEvent = { status: 'initiate' | 'download' | 'progress' | 'done' | 'ready'; file?: string; name?: string; progress?: number; loaded?: number; total?: number };

type TransformersModule = typeof import('@huggingface/transformers');

let runtimePromise: Promise<TransformersModule> | null = null;

async function loadRuntime(): Promise<TransformersModule> {
  if (!runtimePromise) {
    runtimePromise = import('@huggingface/transformers').then((module) => {
      // Same-origin ONNX Runtime WASM (copied to dist/ort at build time);
      // no CDN request, and the files are cached by the service worker.
      module.env.allowLocalModels = false;
      module.env.useBrowserCache = true;
      const wasm = module.env.backends.onnx.wasm as { wasmPaths?: string } | undefined;
      if (wasm) wasm.wasmPaths = '/ort/';
      return module;
    });
  }
  return runtimePromise;
}

const pipelineCache = new Map<string, Promise<unknown>>();

async function getGenerator(modelId: string, device: OnnxDevice, onProgress?: (fraction: number, label: string) => void) {
  const key = `${modelId}|${device}`;
  if (!pipelineCache.has(key)) {
    pipelineCache.set(key, (async () => {
      const { pipeline } = await loadRuntime();
      return pipeline('text-generation', modelId, {
        dtype: 'q4',
        device,
        progress_callback: (raw: unknown) => {
          if (!onProgress) return;
          const event = raw as ProgressEvent;
          if (event.status === 'progress' && typeof event.progress === 'number') {
            onProgress(Math.max(0, Math.min(1, event.progress / 100)), event.file || event.name || 'model');
          } else if (event.status === 'ready') {
            onProgress(1, 'ready');
          }
        },
      });
    })());
  }
  return pipelineCache.get(key) as Promise<(messages: Array<{ role: string; content: string }>, options: Record<string, unknown>) => Promise<unknown>>;
}

/** True when every cached file for the model is present in the Cache API. */
export async function modelInstalled(modelId: string = DEFAULT_ONNX_MODEL): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    if (!(await caches.has(ONNX_CACHE_NAME))) return false;
    const cache = await caches.open(ONNX_CACHE_NAME);
    const keys = await cache.keys();
    const modelKeys = keys.filter((request) => request.url.includes(modelId));
    // The quantized weights file is the large one and must be present.
    const hasWeights = modelKeys.some((request) => /\.onnx/.test(request.url));
    const hasConfig = modelKeys.some((request) => /config\.json/.test(request.url));
    return modelKeys.length >= 3 && hasWeights && hasConfig;
  } catch {
    return false;
  }
}

export type InstallOptions = {
  modelId?: string;
  device?: OnnxDevice;
  onProgress?: (fraction: number, label: string) => void;
};

/**
 * Downloads the model into the browser cache and warms the pipeline. This is
 * the only function that may fetch model files from the network.
 */
export async function installModel(options: InstallOptions = {}): Promise<{ modelId: string; device: OnnxDevice }> {
  const modelId = options.modelId ?? DEFAULT_ONNX_MODEL;
  const device = options.device ?? await resolveOnnxDevice();
  if (!device) throw new Error('ONNX local inference is not available in this browser (no WebAssembly).');
  try {
    const generator = await getGenerator(modelId, device, options.onProgress);
    // A short warm-up confirms the pipeline actually runs.
    await generator([{ role: 'user', content: 'Reply with the single word: ready' }], { max_new_tokens: 4, do_sample: false });
    return { modelId, device };
  } catch (error) {
    if (device === 'webgpu') {
      // WebGPU adapter existed but the session failed: retry on the CPU backend.
      pipelineCache.delete(`${modelId}|webgpu`);
      const generator = await getGenerator(modelId, 'wasm', options.onProgress);
      await generator([{ role: 'user', content: 'Reply with the single word: ready' }], { max_new_tokens: 4, do_sample: false });
      return { modelId, device: 'wasm' };
    }
    throw error;
  }
}

export async function deleteModel(modelId: string = DEFAULT_ONNX_MODEL): Promise<void> {
  pipelineCache.clear();
  if (typeof caches === 'undefined') return;
  if (!(await caches.has(ONNX_CACHE_NAME))) return;
  const cache = await caches.open(ONNX_CACHE_NAME);
  const keys = await cache.keys();
  await Promise.all(keys.filter((request) => request.url.includes(modelId)).map((request) => cache.delete(request)));
}

export type OnnxBriefOptions = {
  idea: string;
  instruction?: string;
  modelId?: string;
  device?: OnnxDevice;
  onProgress?: (fraction: number, label: string) => void;
};

export type OnnxBriefResult = { text: string; latencyMs: number; device: OnnxDevice; modelId: string };

function extractReply(output: unknown): string {
  const first = Array.isArray(output) ? output[0] : output;
  if (first && typeof first === 'object') {
    const generated = (first as { generated_text?: unknown }).generated_text;
    if (typeof generated === 'string') return generated.trim();
    if (Array.isArray(generated)) {
      const last = generated[generated.length - 1] as { content?: unknown } | undefined;
      if (last && typeof last.content === 'string') return last.content.trim();
    }
  }
  return '';
}

/**
 * Runs one build-brief request on the ONNX model entirely in the browser.
 * The model must already be installed (or the first call downloads it).
 */
export async function generateOnnxBrief(options: OnnxBriefOptions): Promise<OnnxBriefResult> {
  const modelId = options.modelId ?? DEFAULT_ONNX_MODEL;
  const device = options.device ?? await resolveOnnxDevice();
  if (!device) throw new Error('ONNX local inference is not available in this browser (no WebAssembly).');
  const started = performance.now();
  const generator = await getGenerator(modelId, device, options.onProgress);
  const prompt = `You are X, a practical product and software studio partner. Turn the idea into a short project brief with the headings Outcome, MVP, Build sequence, Risks. Be specific and concise.${options.instruction ? `\n\n${options.instruction}` : ''}\n\nIdea:\n${options.idea.trim().slice(0, 1500)}`;
  const output = await generator([{ role: 'user', content: prompt }], {
    max_new_tokens: 220,
    do_sample: false,
    return_full_text: false,
  });
  const text = extractReply(output);
  if (!text) throw new Error('The ONNX model returned an empty response.');
  return { text, latencyMs: Math.round(performance.now() - started), device, modelId };
}
