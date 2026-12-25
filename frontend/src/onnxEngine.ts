// ONNX local inference (Transformers.js + ONNX Runtime Web).
//
// This is the third local engine: a real downloadable model that runs in the
// browser on WebGPU (when the browser exposes a working adapter) or on the
// WASM CPU backend. It is loaded lazily — nothing from the runtime is part of
// the initial bundle until a model is installed.
//
// Lifecycle:
//   - models are listed in onnxModels.ts with a pinned Hugging Face revision
//     and SHA-256 hashes for every file that is downloaded;
//   - the model is NOT downloaded until the user clicks the explicit download
//     button (installModel);
//   - Transformers.js stores model files in the Cache API
//     ("transformers-cache"), so a second visit and offline use read from the
//     cache instead of the network; verifyModelIntegrity() re-hashes them;
//   - the ONNX Runtime WASM files are served from /ort/ (copied from the npm
//     package at build time) so no third-party CDN is contacted;
//   - generation streams tokens (TextStreamer), can be cancelled through an
//     AbortSignal, and reuses a warm pipeline per model and device.
//
// The model runs entirely in this browser tab. No prompt text leaves the
// device on this path.

import { ONNX_MODELS, DEFAULT_ONNX_MODEL, modelSpec, preferredInstalledModel, type OnnxModelSpec } from './onnxModels';

export { ONNX_MODELS, DEFAULT_ONNX_MODEL, modelSpec, preferredInstalledModel };
export type { OnnxModelSpec };

export const ONNX_CACHE_NAME = 'transformers-cache';

export type OnnxDevice = 'webgpu' | 'wasm';

export type OnnxCapability = { wasm: boolean; webgpu: boolean; threads: boolean; memoryGb: number | null };

export function onnxCapability(scope: unknown = globalThis): OnnxCapability {
  const global = scope as {
    WebAssembly?: unknown;
    navigator?: { gpu?: unknown; hardwareConcurrency?: number; deviceMemory?: number };
    crossOriginIsolated?: boolean;
  };
  const wasm = typeof global.WebAssembly === 'object' && global.WebAssembly !== null;
  const webgpu = Boolean(global.navigator?.gpu);
  const threads = Boolean(global.crossOriginIsolated) && (global.navigator?.hardwareConcurrency ?? 0) > 1;
  const memoryGb = typeof global.navigator?.deviceMemory === 'number' ? global.navigator.deviceMemory : null;
  return { wasm, webgpu, threads, memoryGb };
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

/** New tokens allowed per response: more on WebGPU, fewer on the CPU backend. */
export function maxNewTokensFor(device: OnnxDevice): number {
  return device === 'webgpu' ? 256 : 160;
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

type Generator = (messages: Array<{ role: string; content: string }>, options: Record<string, unknown>) => Promise<unknown> & { tokenizer?: unknown };

const pipelineCache = new Map<string, Promise<Generator>>();

function specFor(modelId: string): OnnxModelSpec {
  const spec = modelSpec(modelId);
  if (!spec) throw new Error(`Unknown local model "${modelId}".`);
  return spec;
}

async function getGenerator(modelId: string, device: OnnxDevice, onProgress?: (fraction: number, label: string) => void) {
  const spec = specFor(modelId);
  const key = `${spec.id}|${spec.revision}|${device}`;
  if (!pipelineCache.has(key)) {
    pipelineCache.set(key, (async () => {
      const { pipeline } = await loadRuntime();
      return pipeline('text-generation', spec.id, {
        dtype: spec.dtype,
        device,
        // Pinned revision: the files that are fetched are the ones whose
        // hashes are listed in the registry.
        revision: spec.revision,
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
  return pipelineCache.get(key) as Promise<Generator>;
}

/** Releases the warm pipeline for a model (all devices) to free memory. */
export function disposeOnnxPipeline(modelId: string = DEFAULT_ONNX_MODEL): void {
  for (const key of [...pipelineCache.keys()]) {
    if (key.startsWith(`${modelId}|`)) pipelineCache.delete(key);
  }
}

async function cachedModelEntries(modelId: string) {
  if (typeof caches === 'undefined') return [];
  if (!(await caches.has(ONNX_CACHE_NAME))) return [];
  const cache = await caches.open(ONNX_CACHE_NAME);
  const keys = await cache.keys();
  return keys.filter((request) => request.url.includes(modelId));
}

/** True when every pinned file for the model is present in the Cache API. */
export async function modelInstalled(modelId: string = DEFAULT_ONNX_MODEL): Promise<boolean> {
  const spec = modelSpec(modelId);
  if (!spec) return false;
  try {
    const entries = await cachedModelEntries(modelId);
    if (!entries.length) return false;
    return spec.files.every((file) => entries.some((request) => request.url.endsWith(`/${file.path}`)));
  } catch {
    return false;
  }
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export type IntegrityReport = { ok: boolean; checked: number; missing: string[]; mismatched: string[] };

/**
 * Re-hashes the cached model files and compares them with the pinned hashes.
 * Runs entirely on the Cache API contents — no network.
 */
export async function verifyModelIntegrity(modelId: string = DEFAULT_ONNX_MODEL): Promise<IntegrityReport> {
  const spec = specFor(modelId);
  const entries = await cachedModelEntries(modelId);
  const missing: string[] = [];
  const mismatched: string[] = [];
  let checked = 0;
  for (const file of spec.files) {
    const request = entries.find((entry) => entry.url.endsWith(`/${file.path}`));
    if (!request) { missing.push(file.path); continue; }
    try {
      const cache = await caches.open(ONNX_CACHE_NAME);
      const response = await cache.match(request);
      if (!response) { missing.push(file.path); continue; }
      const actual = await sha256Hex(await response.arrayBuffer());
      checked += 1;
      if (actual !== file.sha256) mismatched.push(file.path);
    } catch {
      mismatched.push(file.path);
    }
  }
  return { ok: missing.length === 0 && mismatched.length === 0, checked, missing, mismatched };
}

export type InstallOptions = {
  modelId?: string;
  device?: OnnxDevice;
  onProgress?: (fraction: number, label: string) => void;
};

/**
 * Downloads the pinned model into the browser cache and warms the pipeline.
 * This is the only function that may fetch model files from the network.
 */
export async function installModel(options: InstallOptions = {}): Promise<{ modelId: string; device: OnnxDevice }> {
  const modelId = options.modelId ?? DEFAULT_ONNX_MODEL;
  const device = options.device ?? await resolveOnnxDevice();
  if (!device) throw new Error('ONNX local inference is not available in this browser (no WebAssembly).');
  try {
    const generator = await getGenerator(modelId, device, options.onProgress);
    await generator([{ role: 'user', content: 'Reply with the single word: ready' }], { max_new_tokens: 4, do_sample: false });
    return { modelId, device };
  } catch (error) {
    if (device === 'webgpu') {
      // WebGPU adapter existed but the session failed: retry on the CPU backend.
      disposeOnnxPipeline(modelId);
      const generator = await getGenerator(modelId, 'wasm', options.onProgress);
      await generator([{ role: 'user', content: 'Reply with the single word: ready' }], { max_new_tokens: 4, do_sample: false });
      return { modelId, device: 'wasm' };
    }
    throw error;
  }
}

export async function deleteModel(modelId: string = DEFAULT_ONNX_MODEL): Promise<void> {
  disposeOnnxPipeline(modelId);
  const entries = await cachedModelEntries(modelId);
  if (!entries.length) return;
  const cache = await caches.open(ONNX_CACHE_NAME);
  await Promise.all(entries.map((request) => cache.delete(request)));
}

export type OnnxBriefOptions = {
  idea: string;
  instruction?: string;
  modelId?: string;
  device?: OnnxDevice;
  signal?: AbortSignal;
  onProgress?: (fraction: number, label: string) => void;
  onToken?: (chunk: string, elapsedMs: number) => void;
};

export type OnnxBriefResult = {
  text: string;
  latencyMs: number;
  firstTokenMs: number | null;
  tokens: number;
  device: OnnxDevice;
  modelId: string;
  aborted: boolean;
};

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

/** Context budget: the idea is capped so the prompt stays inside the model's window. */
export function buildOnnxPrompt(idea: string, instruction?: string): string {
  return `You are X, a practical product and software studio partner. Turn the idea into a short project brief with the headings Outcome, MVP, Build sequence, Risks. Be specific and concise.${instruction ? `\n\n${instruction}` : ''}\n\nIdea:\n${idea.trim().slice(0, 1500)}`;
}

/**
 * Runs one build-brief request on the ONNX model entirely in the browser,
 * streaming tokens to `onToken`. The model must already be installed.
 */
export async function generateOnnxBriefStream(options: OnnxBriefOptions): Promise<OnnxBriefResult> {
  const modelId = options.modelId ?? DEFAULT_ONNX_MODEL;
  const device = options.device ?? await resolveOnnxDevice();
  if (!device) throw new Error('ONNX local inference is not available in this browser (no WebAssembly).');
  const started = performance.now();
  const generator = await getGenerator(modelId, device, options.onProgress);
  const { TextStreamer } = await loadRuntime();
  const prompt = buildOnnxPrompt(options.idea, options.instruction);
  const tokenizer = (generator as unknown as { tokenizer?: unknown }).tokenizer;
  let firstTokenMs: number | null = null;
  let tokens = 0;
  let streamed = '';
  const streamer = tokenizer
    ? new TextStreamer(tokenizer as never, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (chunk: string) => {
          if (!chunk) return;
          if (firstTokenMs === null) firstTokenMs = Math.round(performance.now() - started);
          tokens += 1;
          streamed += chunk;
          options.onToken?.(chunk, Math.round(performance.now() - started));
        },
      })
    : undefined;
  // transformers.js stopping criteria are callable objects (the Callable base
  // invokes _call when called). A plain object throws "not a function".
  const isAborted = () => [Boolean(options.signal?.aborted)];
  const abortCriteria = Object.assign(isAborted, { _call: isAborted });
  const output = await generator([{ role: 'user', content: prompt }], {
    max_new_tokens: maxNewTokensFor(device),
    do_sample: false,
    return_full_text: false,
    ...(streamer ? { streamer } : {}),
    stopping_criteria: [abortCriteria],
  });
  const text = extractReply(output) || streamed;
  const aborted = Boolean(options.signal?.aborted);
  if (!text && !aborted) throw new Error('The ONNX model returned an empty response.');
  return { text, latencyMs: Math.round(performance.now() - started), firstTokenMs, tokens, device, modelId, aborted };
}

/** Non-streaming wrapper kept for callers that only need the final text. */
export async function generateOnnxBrief(options: OnnxBriefOptions): Promise<OnnxBriefResult> {
  return generateOnnxBriefStream(options);
}

/** Releases every warm pipeline (call when the model is no longer needed). */
export function disposeAllOnnxPipelines(): void {
  pipelineCache.clear();
}
