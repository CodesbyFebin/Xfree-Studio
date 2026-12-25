// Direct local inference through Chrome's built-in Prompt API (LanguageModel).
//
// This is a second local engine, independent of Firebase AI Logic's on-device
// mode: when Chrome exposes `LanguageModel`, the Studio can talk to Gemini
// Nano directly. It never touches the network; cloud fallback stays governed
// by privacy.ts and the Remote Config policy.
//
// Detection is by feature probing only. In browsers without the API (or with
// the model unavailable) the probe reports `unavailable` and the Firebase
// on-device path is used instead. Whether a device really runs the model is
// verified only by a successful `prompt()` call.

import { ONNX_MODELS, modelInstalled, onnxCapability, preferredInstalledModel, resolveOnnxDevice } from './onnxEngine';

export type LocalEngineId = 'chrome-prompt-api' | 'onnx-webgpu' | 'onnx-wasm' | 'firebase-on-device';
export type LocalEngineState = 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unknown';
export type LocalEngineStatus = { id: LocalEngineId; state: LocalEngineState; detail: string };

export type PromptSession = {
  prompt: (text: string) => Promise<string>;
  destroy?: () => void;
};

type LanguageModelApi = {
  availability?: () => Promise<string>;
  create: (options: Record<string, unknown>) => Promise<PromptSession>;
};

function promptApiFrom(scope: unknown): LanguageModelApi | null {
  const record = scope as { LanguageModel?: unknown; ai?: { languageModel?: unknown } } | null;
  if (!record) return null;
  const candidate = record.LanguageModel ?? record.ai?.languageModel;
  if (!candidate || typeof (candidate as LanguageModelApi).create !== 'function') return null;
  return candidate as LanguageModelApi;
}

const KNOWN_STATES: LocalEngineState[] = ['available', 'downloadable', 'downloading', 'unavailable'];

export async function probeChromePromptApi(scope: unknown = globalThis): Promise<LocalEngineStatus> {
  const api = promptApiFrom(scope);
  if (!api) {
    return { id: 'chrome-prompt-api', state: 'unavailable', detail: 'This browser does not expose the built-in LanguageModel (Prompt API).' };
  }
  if (typeof api.availability !== 'function') {
    return { id: 'chrome-prompt-api', state: 'unknown', detail: 'The Prompt API is present but reports no availability state.' };
  }
  try {
    const raw = String(await api.availability());
    const state = (KNOWN_STATES as string[]).includes(raw) ? (raw as LocalEngineState) : 'unknown';
    const detail = state === 'available'
      ? 'The built-in model is ready on this device.'
      : state === 'downloadable'
        ? 'The built-in model can be downloaded; the first session will fetch it.'
        : state === 'downloading'
          ? 'The built-in model is downloading.'
          : state === 'unavailable'
            ? 'The built-in model is not available on this device or browser.'
            : `The Prompt API reported an unknown state (${raw}).`;
    return { id: 'chrome-prompt-api', state, detail };
  } catch {
    return { id: 'chrome-prompt-api', state: 'unknown', detail: 'The availability check failed.' };
  }
}

/** The Firebase on-device path is driven by the SDK, so its state is probed at call time. */
export function firebaseOnDeviceStatus(): LocalEngineStatus {
  return { id: 'firebase-on-device', state: 'unknown', detail: 'Firebase AI Logic prepares Gemini Nano when a request runs.' };
}

/**
 * ONNX Runtime Web engines (Transformers.js). The model is a separate,
 * explicitly downloaded file: `downloadable` means the browser could run it
 * but the model is not cached yet, so it is never selected automatically.
 */
/** The best installed ONNX model id, or null when none is cached. */
export async function installedOnnxModel(): Promise<string | null> {
  const installed: string[] = [];
  for (const model of ONNX_MODELS) {
    if (await modelInstalled(model.id)) installed.push(model.id);
  }
  return preferredInstalledModel(installed)?.id ?? null;
}

export async function probeOnnxEngines(): Promise<LocalEngineStatus[]> {
  const capability = onnxCapability();
  if (!capability.wasm) {
    return [
      { id: 'onnx-webgpu', state: 'unavailable', detail: 'WebAssembly is not available in this browser.' },
      { id: 'onnx-wasm', state: 'unavailable', detail: 'WebAssembly is not available in this browser.' },
    ];
  }
  const installed = (await installedOnnxModel()) !== null;
  const detail = installed ? 'Model is cached on this device.' : 'Model is not downloaded yet; it needs explicit approval to download.';
  const resolved = await resolveOnnxDevice();
  return [
    resolved === 'webgpu'
      ? { id: 'onnx-webgpu', state: installed ? 'available' : 'downloadable', detail: `${detail} WebGPU backend.` }
      : { id: 'onnx-webgpu', state: 'unavailable', detail: 'No WebGPU adapter is available in this browser.' },
    { id: 'onnx-wasm', state: installed ? 'available' : 'downloadable', detail: `${detail} WASM CPU backend.` },
  ];
}

export type LocalEnginePreference = 'auto' | LocalEngineId;

/**
 * Chooses which local engine to try. `auto` prefers the direct Prompt API when
 * it is usable and otherwise leaves the request to the Firebase SDK path.
 * Returns null when a specifically requested engine is not usable.
 */
export function pickLocalEngine(statuses: LocalEngineStatus[], preference: LocalEnginePreference = 'auto'): LocalEngineId | null {
  const usable = (id: LocalEngineId) => {
    const status = statuses.find((item) => item.id === id);
    if (!status) return false;
    // An ONNX model is only selected once it has been installed (available).
    if (id === 'onnx-webgpu' || id === 'onnx-wasm') return status.state === 'available';
    if (id === 'firebase-on-device') return status.state === 'unknown';
    return status.state === 'available' || status.state === 'downloadable' || status.state === 'downloading';
  };
  if (preference !== 'auto') return usable(preference) ? preference : null;
  const chrome = statuses.find((item) => item.id === 'chrome-prompt-api');
  // A Prompt API model that is already available beats everything; one that
  // still needs a browser download loses to an installed ONNX model.
  if (chrome?.state === 'available') return 'chrome-prompt-api';
  if (usable('onnx-webgpu')) return 'onnx-webgpu';
  if (usable('onnx-wasm')) return 'onnx-wasm';
  if (usable('chrome-prompt-api')) return 'chrome-prompt-api';
  return usable('firebase-on-device') ? 'firebase-on-device' : null;
}

export type CreateSessionOptions = {
  languages: string[];
  systemPrompt: string;
  onProgress?: (fraction: number) => void;
  scope?: unknown;
};

export async function createChromePromptSession(options: CreateSessionOptions): Promise<PromptSession> {
  const api = promptApiFrom(options.scope ?? globalThis);
  if (!api) throw new Error('BLOCKED: the built-in LanguageModel (Prompt API) is not available in this browser.');
  const createOptions: Record<string, unknown> = {
    expectedInputs: [{ type: 'text', languages: options.languages }],
    expectedOutputs: [{ type: 'text', languages: options.languages }],
    initialPrompts: [{ role: 'system', content: options.systemPrompt }],
  };
  if (options.onProgress) {
    createOptions.monitor = (monitor: EventTarget) => {
      monitor.addEventListener('downloadprogress', (event) => {
        const loaded = (event as Event & { loaded?: number }).loaded;
        if (typeof loaded === 'number') options.onProgress?.(Math.max(0, Math.min(1, loaded)));
      });
    };
  }
  return api.create(createOptions);
}

export type LocalBriefOptions = {
  idea: string;
  instruction?: string;
  languages?: string[];
  systemPrompt?: string;
  onProgress?: (fraction: number) => void;
  scope?: unknown;
};

export type LocalBriefResult = { text: string; latencyMs: number; engine: 'chrome-prompt-api' };

/**
 * Runs one build-brief request entirely on-device through the Prompt API.
 * No network request is made.
 */
export async function generateLocalBrief(options: LocalBriefOptions): Promise<LocalBriefResult> {
  const started = performance.now();
  const session = await createChromePromptSession({
    languages: options.languages ?? ['en'],
    systemPrompt: options.systemPrompt ?? 'You are X, a practical product and software studio partner. Be specific, concise and honest. Never claim you executed code or deployed a project.',
    onProgress: options.onProgress,
    scope: options.scope,
  });
  try {
    const prompt = `Turn this rough idea into a clear, achievable project brief. Include one primary user problem, a small first release, a testable success signal and concrete next steps. Return plain text with headings: Outcome, MVP, Build sequence, Risks. Keep it concise.${options.instruction ? `\n\n${options.instruction}` : ''}\n\nIdea:\n${options.idea.trim().slice(0, 3000)}`;
    const text = (await session.prompt(prompt)).trim();
    if (!text) throw new Error('The on-device model returned an empty response. Try a more specific idea.');
    return { text, latencyMs: Math.round(performance.now() - started), engine: 'chrome-prompt-api' };
  } finally {
    try { session.destroy?.(); } catch { /* session already closed */ }
  }
}
