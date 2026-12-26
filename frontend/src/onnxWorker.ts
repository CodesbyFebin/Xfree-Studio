/// <reference lib="webworker" />
// Dedicated inference worker for ONNX local models.
//
// Running Transformers.js in a worker keeps the Studio UI responsive while a
// model generates (WASM inference otherwise blocks the main thread for the
// whole response). The worker owns the ONNX Runtime session, the tokenizer and
// the warm pipeline cache; the main thread only sends requests and receives
// progress, streamed tokens and the final result.
//
// Messages in:  install | generate | abort | dispose | ping
// Messages out: progress | token | result | error

import { env, pipeline, TextStreamer } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;
const wasm = env.backends.onnx.wasm as { wasmPaths?: string } | undefined;
if (wasm) wasm.wasmPaths = '/ort/';

type Device = 'wasm' | 'webgpu';

type InstallRequest = { id: number; type: 'install'; modelId: string; revision: string; dtype: string; device: Device };
type GenerateRequest = {
  id: number; type: 'generate'; modelId: string; revision: string; dtype: string; device: Device;
  prompt: string; instruction?: string; maxNewTokens: number; contextTokens: number;
  /** Abort when the first token has not arrived within this many milliseconds. */
  firstTokenTimeoutMs?: number;
};
type AbortRequest = { id: number; type: 'abort'; targetId: number };
type DisposeRequest = { id: number; type: 'dispose'; modelId?: string };
type PingRequest = { id: number; type: 'ping' };
type Request = InstallRequest | GenerateRequest | AbortRequest | DisposeRequest | PingRequest;

const ctx = self as unknown as DedicatedWorkerGlobalScope;

type Generator = {
  (input: unknown, options?: Record<string, unknown>): Promise<unknown>;
  tokenizer?: {
    apply_chat_template?: (messages: unknown, options?: Record<string, unknown>) => string;
    encode?: (text: string, options?: Record<string, unknown>) => unknown[];
    decode?: (ids: unknown, options?: Record<string, unknown>) => string;
  };
};

const pipelines = new Map<string, Promise<Generator>>();
const aborted = new Map<number, boolean>();
const activeGenerations = new Map<number, number>(); // request id -> abort id

function keyOf(modelId: string, revision: string, device: Device) {
  return `${modelId}|${revision}|${device}`;
}

async function getGenerator(modelId: string, revision: string, dtype: string, device: Device, onProgress?: (fraction: number, label: string) => void) {
  const key = keyOf(modelId, revision, device);
  if (!pipelines.has(key)) {
    // One pipeline per model at a time: a second session on another device
    // (e.g. WebGPU then WASM) doubles the memory and can fail with bad_alloc.
    for (const [existingKey, existing] of [...pipelines]) {
      if (existingKey.startsWith(`${modelId}|${revision}|`) && existingKey !== key) {
        pipelines.delete(existingKey);
        try {
          const old = await existing;
          await (old as unknown as { dispose?: () => Promise<void> }).dispose?.();
        } catch { /* already gone */ }
      }
    }
    pipelines.set(key, (async () => {
      const generator = await pipeline('text-generation', modelId, {
        dtype: dtype as 'q4' | 'q4f16',
        device,
        revision,
        progress_callback: (raw: unknown) => {
          if (!onProgress) return;
          const event = raw as { status?: string; progress?: number; file?: string; name?: string };
          if (event.status === 'progress' && typeof event.progress === 'number') {
            onProgress(Math.max(0, Math.min(1, event.progress / 100)), event.file || event.name || 'model');
          } else if (event.status === 'ready') {
            onProgress(1, 'ready');
          }
        },
      });
      return generator as unknown as Generator;
    })());
  }
  return pipelines.get(key) as Promise<Generator>;
}

function post(message: Record<string, unknown>, transfer?: Transferable[]) {
  ctx.postMessage(message, (transfer ?? []) as never);
}

/**
 * Builds the chat prompt with the tokenizer's template and enforces a token
 * budget: the idea text is shortened until the prompt fits `contextTokens`.
 */
function buildPrompt(generator: Generator, idea: string, instruction: string | undefined, contextTokens: number) {
  const tokenizer = generator.tokenizer;
  const template = (messages: Array<{ role: string; content: string }>) => {
    if (tokenizer?.apply_chat_template) {
      try {
        // enable_thinking=false asks Qwen3-style templates to skip the
        // <think> block; templates without that variable ignore the option.
        return tokenizer.apply_chat_template(messages, { tokenize: false, add_generation_prompt: true, enable_thinking: false });
      } catch { /* fall through to a plain prompt */ }
    }
    return messages.map((message) => message.content).join('\n\n');
  };
  const countTokens = (text: string) => {
    try { return tokenizer?.encode ? tokenizer.encode(text, { add_special_tokens: false }).length : Math.ceil(text.length / 4); }
    catch { return Math.ceil(text.length / 4); }
  };
  const compose = (ideaText: string) => `You are X, a practical product and software studio partner. Turn the idea into a short project brief with the headings Outcome, MVP, Build sequence, Risks. Be specific and concise.${instruction ? `\n\n${instruction}` : ''}\n\nIdea:\n${ideaText}`;
  let ideaText = idea.trim().slice(0, 6000);
  let prompt = template([{ role: 'user', content: compose(ideaText) }]);
  let tokens = countTokens(prompt);
  let guard = 0;
  while (tokens > contextTokens && ideaText.length > 200 && guard < 12) {
    ideaText = ideaText.slice(0, Math.floor(ideaText.length * 0.7));
    prompt = template([{ role: 'user', content: compose(ideaText) }]);
    tokens = countTokens(prompt);
    guard += 1;
  }
  return { prompt, promptTokens: tokens };
}

async function handleInstall(request: InstallRequest) {
  const generator = await getGenerator(request.modelId, request.revision, request.dtype, request.device, (fraction, label) => {
    post({ id: request.id, type: 'progress', fraction, label });
  });
  // Warm-up: a tiny generation proves the session runs.
  await generator([{ role: 'user', content: 'Reply with the single word: ready' }], { max_new_tokens: 4, do_sample: false });
  post({ id: request.id, type: 'result', modelId: request.modelId, device: request.device });
}

async function handleGenerate(request: GenerateRequest) {
  const generator = await getGenerator(request.modelId, request.revision, request.dtype, request.device);
  const started = performance.now();
  const { prompt, promptTokens } = buildPrompt(generator, request.prompt, request.instruction, request.contextTokens);
  const tokenizer = generator.tokenizer;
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
          post({ id: request.id, type: 'token', text: chunk, elapsedMs: Math.round(performance.now() - started) });
        },
      })
    : undefined;
  const isAborted = () => [Boolean(aborted.get(request.id))];
  const abortCriteria = Object.assign(isAborted, { _call: isAborted });
  activeGenerations.set(request.id, request.id);
  let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
  if (request.firstTokenTimeoutMs) {
    timeoutTimer = setTimeout(() => {
      if (firstTokenMs === null) aborted.set(request.id, true);
    }, request.firstTokenTimeoutMs);
  }
  try {
    const output = await generator(prompt, {
      max_new_tokens: request.maxNewTokens,
      do_sample: false,
      return_full_text: false,
      ...(streamer ? { streamer } : {}),
      stopping_criteria: [abortCriteria],
    });
    const first = Array.isArray(output) ? output[0] : output;
    const generated = (first as { generated_text?: unknown } | undefined)?.generated_text;
    const text = (typeof generated === 'string' ? generated : streamed).trim();
    post({
      id: request.id,
      type: 'result',
      text,
      latencyMs: Math.round(performance.now() - started),
      firstTokenMs,
      tokens,
      promptTokens,
      aborted: Boolean(aborted.get(request.id)),
      device: request.device,
      modelId: request.modelId,
    });
  } finally {
    if (timeoutTimer) clearTimeout(timeoutTimer);
    activeGenerations.delete(request.id);
    aborted.delete(request.id);
  }
}

ctx.addEventListener('message', (event: MessageEvent<Request>) => {
  const request = event.data;
  if (request.type === 'abort') {
    aborted.set(request.targetId, true);
    return;
  }
  if (request.type === 'dispose') {
    for (const key of [...pipelines.keys()]) {
      if (!request.modelId || key.startsWith(`${request.modelId}|`)) pipelines.delete(key);
    }
    post({ id: request.id, type: 'result' });
    return;
  }
  if (request.type === 'ping') {
    post({ id: request.id, type: 'result', pong: true });
    return;
  }
  const run = request.type === 'install' ? handleInstall(request) : handleGenerate(request);
  run.catch((error: unknown) => {
    post({ id: request.id, type: 'error', message: error instanceof Error ? error.message : String(error) });
  });
});
