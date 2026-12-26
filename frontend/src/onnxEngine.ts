// ONNX local inference client (Transformers.js + ONNX Runtime Web).
//
// Inference runs in a dedicated Web Worker (onnxWorker.ts) so the Studio UI
// stays responsive while a model generates. This module is the main-thread
// client:
//   - model files are listed in onnxModels.ts with a pinned Hugging Face
//     revision and SHA-256 hashes; a model is downloaded only on an explicit
//     installModel() call, and the install is transactional: the files are
//     verified against the pinned hashes before the model is marked installed,
//     and a failed or interrupted install is cleaned up;
//   - the Cache API ("transformers-cache") holds the model files, so a second
//     visit and offline use read from the cache; verifyModelIntegrity()
//     re-hashes them and modelInstalled() checks that every pinned file exists;
//   - generation streams tokens, can be cancelled through an AbortSignal, and
//     reuses a warm pipeline in the worker per model and device;
//   - reasoning blocks (<think>…) are removed from the returned text.
//
// The model runs entirely in this browser. No prompt text leaves the device.

import { ONNX_MODELS, DEFAULT_ONNX_MODEL, modelSpec, preferredInstalledModel, type OnnxModelSpec } from './onnxModels';

export { ONNX_MODELS, DEFAULT_ONNX_MODEL, modelSpec, preferredInstalledModel };
export type { OnnxModelSpec };

export const ONNX_CACHE_NAME = 'transformers-cache';
const INSTALL_FLAG_PREFIX = 'xfree-onnx:install:';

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

export type DevicePreference = 'auto' | 'wasm' | 'webgpu';
const DEVICE_PREFERENCE_KEY = 'xfree-onnx:device';

export function getDevicePreference(): DevicePreference {
  if (typeof localStorage === 'undefined') return 'auto';
  try {
    const value = localStorage.getItem(DEVICE_PREFERENCE_KEY);
    return value === 'wasm' || value === 'webgpu' ? value : 'auto';
  } catch { return 'auto'; }
}

export function setDevicePreference(preference: DevicePreference): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (preference === 'auto') localStorage.removeItem(DEVICE_PREFERENCE_KEY);
    else localStorage.setItem(DEVICE_PREFERENCE_KEY, preference);
  } catch { /* storage unavailable */ }
}

/**
 * Resolves the device: an explicit preference wins; otherwise a real WebGPU
 * adapter is requested. A browser can expose `navigator.gpu` and still fail
 * to create an adapter, and a software (fallback) adapter is far too slow for
 * generation — in both cases WASM is used.
 */
export async function resolveOnnxDevice(scope: unknown = globalThis): Promise<OnnxDevice | null> {
  const capability = onnxCapability(scope);
  if (!capability.wasm) return null;
  const preference = getDevicePreference();
  if (preference === 'wasm') return 'wasm';
  if (capability.webgpu) {
    try {
      const gpu = (scope as { navigator?: { gpu?: { requestAdapter?: () => Promise<unknown | null> } } }).navigator?.gpu;
      const adapter = await gpu?.requestAdapter?.() as { isFallbackAdapter?: boolean } | null | undefined;
      if (adapter && !adapter.isFallbackAdapter) return 'webgpu';
    } catch { /* fall through to WASM */ }
  }
  return 'wasm';
}

/** New tokens allowed per response: more on WebGPU, fewer on the CPU backend. */
export function maxNewTokensFor(device: OnnxDevice): number {
  return device === 'webgpu' ? 256 : 160;
}

/** Prompt token budget handed to the worker's tokenizer-aware truncation. */
export const CONTEXT_TOKEN_BUDGET = 3072;
/** How long a WebGPU generation may take to produce its first token before the WASM fallback runs. */
export const FIRST_TOKEN_TIMEOUT_MS = 60000;

export type ModelEligibility = { eligible: boolean; reason?: string };

/**
 * Hardware eligibility before a download: a model that needs WebGPU (or more
 * memory than the device reports) is not offered for download on a device
 * that cannot run it.
 */
export function modelEligibility(spec: OnnxModelSpec, device: OnnxDevice | null, memoryGb: number | null): ModelEligibility {
  if (!device) return { eligible: false, reason: 'This browser cannot run local models (no WebAssembly).' };
  if (spec.requirements?.requiresWebGpu && device !== 'webgpu') {
    return { eligible: false, reason: `${spec.label} needs a working WebGPU adapter; this device only has the WASM CPU backend.` };
  }
  if (spec.requirements?.minMemoryGb && memoryGb !== null && memoryGb < spec.requirements.minMemoryGb) {
    return { eligible: false, reason: `${spec.label} needs about ${spec.requirements.minMemoryGb} GB of memory; this device reports ${memoryGb} GB.` };
  }
  return { eligible: true };
}

/** Removes reasoning blocks from a model answer; returns '' when only reasoning remains. */
export function stripReasoning(text: string): string {
  const withoutBlocks = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
  // An unterminated <think> means the answer never left the reasoning block.
  if (/<think>/i.test(withoutBlocks)) return '';
  return withoutBlocks.replace(/^\s+|\s+$/g, '');
}

// --- worker client -----------------------------------------------------------------

type WorkerRequest =
  | { id: number; type: 'install'; modelId: string; revision: string; dtype: string; device: OnnxDevice }
  | { id: number; type: 'generate'; modelId: string; revision: string; dtype: string; device: OnnxDevice; prompt: string; instruction?: string; maxNewTokens: number; contextTokens: number }
  | { id: number; type: 'abort'; targetId: number }
  | { id: number; type: 'dispose'; modelId?: string }
  | { id: number; type: 'ping' };

type WorkerReply =
  | { id: number; type: 'progress'; fraction: number; label: string }
  | { id: number; type: 'token'; text: string; elapsedMs: number }
  | { id: number; type: 'result'; [key: string]: unknown }
  | { id: number; type: 'error'; message: string };

type DistributiveOmit<T, K extends keyof never> = T extends unknown ? Omit<T, K> : never;
type WorkerRequestInput = DistributiveOmit<WorkerRequest, 'id'>;

type Pending = {
  resolve: (value: Record<string, unknown>) => void;
  reject: (error: Error) => void;
  onProgress?: (fraction: number, label: string) => void;
  onToken?: (text: string, elapsedMs: number) => void;
};

let worker: Worker | null = null;
let nextRequestId = 1;
const pending = new Map<number, Pending>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./onnxWorker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (event: MessageEvent<WorkerReply>) => {
      const reply = event.data;
      const entry = pending.get(reply.id);
      if (!entry) return;
      if (reply.type === 'progress') { entry.onProgress?.(reply.fraction, reply.label); return; }
      if (reply.type === 'token') { entry.onToken?.(reply.text, reply.elapsedMs); return; }
      pending.delete(reply.id);
      if (reply.type === 'error') entry.reject(new Error(reply.message));
      else entry.resolve(reply as unknown as Record<string, unknown>);
    });
    worker.addEventListener('error', (event) => {
      const error = new Error(event.message || 'The inference worker failed.');
      for (const entry of pending.values()) entry.reject(error);
      pending.clear();
      worker?.terminate();
      worker = null;
    });
  }
  return worker;
}

function callWorker(message: WorkerRequestInput, handlers: Partial<Pending> = {}): Promise<Record<string, unknown>> {
  const id = nextRequestId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress: handlers.onProgress, onToken: handlers.onToken });
    getWorker().postMessage({ ...message, id } as WorkerRequest);
  });
}

// --- installation transaction --------------------------------------------------------

function setInstallFlag(modelId: string, value: 'in-progress' | 'complete' | null): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (value === null) localStorage.removeItem(`${INSTALL_FLAG_PREFIX}${modelId}`);
    else localStorage.setItem(`${INSTALL_FLAG_PREFIX}${modelId}`, JSON.stringify({ state: value, at: Date.now() }));
  } catch { /* storage unavailable */ }
}

function installFlag(modelId: string): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${INSTALL_FLAG_PREFIX}${modelId}`);
    return raw ? (JSON.parse(raw) as { state?: string }).state ?? null : null;
  } catch { return null; }
}

async function cachedModelEntries(modelId: string) {
  if (typeof caches === 'undefined') return [];
  if (!(await caches.has(ONNX_CACHE_NAME))) return [];
  const cache = await caches.open(ONNX_CACHE_NAME);
  const keys = await cache.keys();
  return keys.filter((request) => request.url.includes(modelId));
}

/** True when every pinned file for the model is present and its install completed. */
export async function modelInstalled(modelId: string = DEFAULT_ONNX_MODEL): Promise<boolean> {
  const spec = modelSpec(modelId);
  if (!spec) return false;
  if (installFlag(modelId) !== 'complete') return false;
  try {
    const entries = await cachedModelEntries(modelId);
    if (!entries.length) return false;
    return spec.files.every((file) => entries.some((request) => request.url.endsWith(`/${file.path}`)));
  } catch { return false; }
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export type IntegrityReport = { ok: boolean; checked: number; missing: string[]; mismatched: string[] };

/** Re-hashes the cached model files and compares them with the pinned hashes. */
export async function verifyModelIntegrity(modelId: string = DEFAULT_ONNX_MODEL): Promise<IntegrityReport> {
  const spec = modelSpec(modelId);
  if (!spec) return { ok: false, checked: 0, missing: [], mismatched: ['unknown-model'] };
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
    } catch { mismatched.push(file.path); }
  }
  return { ok: missing.length === 0 && mismatched.length === 0, checked, missing, mismatched };
}

/** Deletes every cached file for a model and forgets its install flag. */
export async function deleteModel(modelId: string = DEFAULT_ONNX_MODEL): Promise<void> {
  setInstallFlag(modelId, null);
  const entries = await cachedModelEntries(modelId);
  if (entries.length) {
    const cache = await caches.open(ONNX_CACHE_NAME);
    await Promise.all(entries.map((request) => cache.delete(request)));
  }
  if (worker) { await callWorker({ type: 'dispose', modelId }).catch(() => undefined); }
}

/**
 * Cleans up installs that were interrupted (the page was closed mid-download).
 * Runs at startup: a model flagged "in-progress" is not trusted and its
 * partial files are removed so the next install starts from a clean cache.
 */
export async function recoverInterruptedInstalls(): Promise<string[]> {
  const cleaned: string[] = [];
  for (const model of ONNX_MODELS) {
    const flag = installFlag(model.id);
    if (flag === 'in-progress') {
      const entries = await cachedModelEntries(model.id);
      if (entries.length) {
        const cache = await caches.open(ONNX_CACHE_NAME);
        await Promise.all(entries.map((request) => cache.delete(request)));
      }
      setInstallFlag(model.id, null);
      cleaned.push(model.id);
    }
  }
  return cleaned;
}

/**
 * Transformers.js looks up some metadata (tokenizer_config.json, config.json)
 * without the pinned revision — the URL falls back to resolve/main. While
 * online that is a harmless Range request; offline after a restart it fails
 * with "Failed to fetch" and the pipeline cannot start. Mirror the cached
 * pinned copy of the small metadata files under the resolve/main URL so the
 * revision-less lookups are answered from the cache too.
 */
async function mirrorMetadataToMain(modelId: string): Promise<void> {
  const spec = modelSpec(modelId);
  if (!spec || typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(ONNX_CACHE_NAME);
    const entries = await cache.keys();
    for (const file of spec.files) {
      if (file.size > 1_000_000) continue; // metadata-sized files only
      const pinned = entries.find((request) => request.url.includes(`/${spec.revision}/`) && request.url.endsWith(`/${file.path}`));
      if (!pinned) continue;
      const mainUrl = `https://huggingface.co/${spec.id}/resolve/main/${file.path}`;
      if (await cache.match(mainUrl)) continue;
      const response = await cache.match(pinned);
      if (response) await cache.put(mainUrl, response.clone());
    }
  } catch { /* best effort */ }
}

export type InstallOptions = {
  modelId?: string;
  device?: OnnxDevice;
  onProgress?: (fraction: number, label: string) => void;
};

export type InstallResult = { modelId: string; device: OnnxDevice; integrity: IntegrityReport };

/**
 * Transactional install: download (worker), verify every pinned file, and only
 * then mark the model installed. Any failure or mismatch removes the partial
 * files so the cache never holds a half-verified model.
 */
export async function installModel(options: InstallOptions = {}): Promise<InstallResult> {
  const modelId = options.modelId ?? DEFAULT_ONNX_MODEL;
  const spec = modelSpec(modelId);
  if (!spec) throw new Error(`Unknown local model "${modelId}".`);
  const device = options.device ?? await resolveOnnxDevice();
  const eligibility = modelEligibility(spec, device, onnxCapability().memoryGb);
  if (!device || !eligibility.eligible) throw new Error(eligibility.reason ?? 'ONNX local inference is not available in this browser.');
  setInstallFlag(modelId, 'in-progress');
  try {
    try {
      await callWorker(
        { type: 'install', modelId, revision: spec.revision, dtype: spec.dtype, device },
        { onProgress: options.onProgress },
      );
    } catch (error) {
      // A WebGPU adapter can exist and still fail to create a session (software
      // adapters, driver limits): retry once on the CPU backend.
      if (device !== 'webgpu') throw error;
      await callWorker({ type: 'dispose', modelId }).catch(() => undefined);
      await callWorker(
        { type: 'install', modelId, revision: spec.revision, dtype: spec.dtype, device: 'wasm' },
        { onProgress: options.onProgress },
      );
    }
    const integrity = await verifyModelIntegrity(modelId);
    if (!integrity.ok) {
      await deleteModel(modelId);
      throw new Error(`Integrity check failed after download: ${[...integrity.missing, ...integrity.mismatched].join(', ')}`);
    }
    setInstallFlag(modelId, 'complete');
    await mirrorMetadataToMain(modelId);
    return { modelId, device, integrity };
  } catch (error) {
    await deleteModel(modelId).catch(() => undefined);
    throw error;
  }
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
  promptTokens: number;
  device: OnnxDevice;
  modelId: string;
  aborted: boolean;
};

/** Runs one build-brief request in the worker, streaming tokens to `onToken`. */
export async function generateOnnxBriefStream(options: OnnxBriefOptions): Promise<OnnxBriefResult> {
  const modelId = options.modelId ?? DEFAULT_ONNX_MODEL;
  const spec = modelSpec(modelId);
  if (!spec) throw new Error(`Unknown local model "${modelId}".`);
  const device = options.device ?? await resolveOnnxDevice();
  if (!device) throw new Error('ONNX local inference is not available in this browser (no WebAssembly).');
  const requestId = nextRequestId;
  const onAbort = () => {
    if (worker) worker.postMessage({ id: nextRequestId++, type: 'abort', targetId: requestId } as WorkerRequest);
  };
  options.signal?.addEventListener('abort', onAbort, { once: true });
  const run = (targetDevice: OnnxDevice, firstTokenTimeoutMs?: number) => callWorker(
    {
      type: 'generate', modelId, revision: spec.revision, dtype: spec.dtype, device: targetDevice,
      prompt: options.idea, instruction: options.instruction,
      maxNewTokens: maxNewTokensFor(targetDevice), contextTokens: CONTEXT_TOKEN_BUDGET,
      ...(firstTokenTimeoutMs ? { firstTokenTimeoutMs } : {}),
    },
    { onProgress: options.onProgress, onToken: options.onToken },
  );
  try {
    let result = await run(device, device === 'webgpu' ? FIRST_TOKEN_TIMEOUT_MS : undefined);
    // A software WebGPU adapter can accept a session and then crawl: when the
    // first-token deadline aborts the generation with only a few tokens, retry
    // once on the WASM CPU backend.
    if (device === 'webgpu' && result.aborted && Number(result.tokens ?? 0) < 8) {
      result = await run('wasm');
    }
    const rawText = String(result.text ?? '');
    const text = stripReasoning(rawText);
    const aborted = Boolean(result.aborted);
    if (!text && !aborted) throw new Error('The ONNX model returned only reasoning text or an empty response.');
    return {
      text,
      latencyMs: Number(result.latencyMs ?? 0),
      firstTokenMs: typeof result.firstTokenMs === 'number' ? result.firstTokenMs : null,
      tokens: Number(result.tokens ?? 0),
      promptTokens: Number(result.promptTokens ?? 0),
      device: (result.device as OnnxDevice) ?? device,
      modelId,
      aborted,
    };
  } finally {
    options.signal?.removeEventListener('abort', onAbort);
  }
}

/** Non-streaming wrapper kept for callers that only need the final text. */
export async function generateOnnxBrief(options: OnnxBriefOptions): Promise<OnnxBriefResult> {
  return generateOnnxBriefStream(options);
}

/** Releases the warm pipeline in the worker for a model (all devices). */
export async function disposeOnnxPipeline(modelId: string = DEFAULT_ONNX_MODEL): Promise<void> {
  if (worker) await callWorker({ type: 'dispose', modelId }).catch(() => undefined);
}

/** Terminates the worker entirely (all pipelines and memory released). */
export function disposeAllOnnxPipelines(): void {
  worker?.terminate();
  worker = null;
  pending.clear();
}
