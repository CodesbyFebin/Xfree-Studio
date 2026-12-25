import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  type GenerationConfig,
  type SchemaRequest,
} from 'firebase/ai';
import { firebaseApp } from './firebaseApp';
import { firebaseAppCheckReady } from './firebaseConfig';
import { cloudAIEnabled, configuredCloudModel, starterGenerationEnabled } from './remoteConfig';
import { generateSpec, type StudioFile, type StudioProject } from './studio';
export { classifyAIError, userFacingAIError } from './aiErrors';

export type AIChoice = 'Hybrid' | 'On-device' | 'Cloud';
export type InferenceSource = 'on_device' | 'in_cloud';
export type AutomaticFallbackEvent = { label: 'Automatic Fallback'; reason: string; source: 'in_cloud' };
export type BuildBrief = { text: string; source: InferenceSource; trace: RoutingTrace; automaticFallback?: AutomaticFallbackEvent };
import { assertCloudConsent, route, type RoutingTrace, type PrivacyLabel } from './privacy';
import { routeLanguage, type LanguageRouting } from './language';
import { firebaseOnDeviceStatus, generateLocalBrief, installedOnnxModel, pickLocalEngine, probeChromePromptApi, probeOnnxEngines, type LocalEngineStatus } from './localEngine';
import { generateOnnxBrief } from './onnxEngine';

export const currentCloudModel = () => configuredCloudModel();

const ai = firebaseApp && firebaseAppCheckReady
  ? getAI(firebaseApp, {
      backend: new GoogleAIBackend(),
      useLimitedUseAppCheckTokens: true,
    })
  : null;

export const hybridAIReady = ai !== null;

const modeByChoice = {
  Hybrid: InferenceMode.PREFER_ON_DEVICE,
  'On-device': InferenceMode.ONLY_ON_DEVICE,
  Cloud: InferenceMode.ONLY_IN_CLOUD,
} as const;

function createModel(choice: AIChoice, generationConfig?: GenerationConfig, language: LanguageRouting = routeLanguage('')) {
  if (!ai) throw new Error('Add the Firebase web config and App Check site key to enable AI.');
  if (choice === 'Cloud' && !cloudAIEnabled()) throw new Error('Cloud AI is paused by the Remote Config policy.');
  return getGenerativeModel(ai, {
    mode: modeByChoice[choice],
    inCloudParams: {
      model: configuredCloudModel(),
      generationConfig: generationConfig ?? { maxOutputTokens: 700, temperature: 0.45 },
    },
    onDeviceParams: {
      createOptions: {
        // Declare the prompt's language to the on-device model, English as fallback.
        expectedInputs: [{ type: 'text', languages: language.deviceLanguages }],
        expectedOutputs: [{ type: 'text', languages: language.deviceLanguages }],
        initialPrompts: [{
          role: 'system',
          content: [{
            type: 'text',
            value: 'You are X, a practical product and software studio partner. Follow the requested task and output format exactly. Be specific, concise, and honest. Never claim you executed code or deployed a project.',
          }],
        }],
      },
    },
  });
}

type GeneratedFilesResponse = { files: StudioFile[] };
const starterResponseSchema: SchemaRequest = {
  type: 'object',
  properties: {
    files: {
      type: 'array',
      maxItems: 9,
      items: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          content: { type: 'string' },
        },
        required: ['path', 'content'],
      },
    },
  },
  required: ['files'],
};

function validateGeneratedProject(prompt: string, value: unknown): StudioProject {
  if (!value || typeof value !== 'object' || !Array.isArray((value as GeneratedFilesResponse).files)) {
    throw new Error('Gemini returned an invalid project structure. Try again or use the local starter.');
  }
  const files = (value as GeneratedFilesResponse).files;
  if (files.length < 3 || files.length > 9) throw new Error('Gemini must return between 3 and 9 generated files.');
  const allowed = new Set(['index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'service-worker.js', 'README.md']);
  const clean: StudioFile[] = [];
  const paths = new Set<string>();
  for (const item of files) {
    if (!item || typeof item.path !== 'string' || typeof item.content !== 'string') throw new Error('Gemini returned a malformed file.');
    const path = item.path.trim();
    if (!allowed.has(path) || paths.has(path) || new TextEncoder().encode(item.content).length > 20_000) throw new Error('Gemini returned a file outside the safe starter allowlist.');
    paths.add(path);
    clean.push({ path, content: item.content });
  }
  if (!paths.has('index.html') || !paths.has('style.css') || !paths.has('app.js')) {
    throw new Error('Gemini starter must include index.html, style.css, and app.js.');
  }
  const html = clean.find(file => file.path === 'index.html')?.content || '';
  if (!/<head\b/i.test(html) || !/<link\b[^>]*href=["']style\.css["']/i.test(html) || !/<script\b[^>]*src=["']app\.js["']/i.test(html)) {
    throw new Error('Gemini starter must link the local stylesheet and script from a valid HTML head.');
  }
  const name = prompt.toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'ai-starter';
  clean.push({ path: 'SPEC.md', content: `# AI generated starter\n\nPrompt: ${prompt.trim().slice(0, 1200)}\n\n${JSON.stringify(generateSpec(prompt), null, 2)}` });
  return { name, prompt: prompt.trim().slice(0, 1200), files: clean, createdAt: new Date().toISOString(), version: 1 };
}

export async function generateAIStarter(
  prompt: string,
  choice: AIChoice,
  consent: boolean,
): Promise<{ project: StudioProject; source: InferenceSource; trace: RoutingTrace }> {
  if (!starterGenerationEnabled()) throw new Error('AI starter generation is paused by Remote Config.');
  if (choice === 'Cloud' && !cloudAIEnabled()) throw new Error('Cloud AI is paused by the Remote Config policy.');
  const normalized = prompt.trim();
  if (!normalized) throw new Error('Describe the application first.');
  let trace = route(normalized, consent ? 'PUBLIC' : 'LOCAL_ONLY', choice);
  assertCloudConsent(choice, consent);
  const policyAllowsCloud = cloudAIEnabled();
  if (choice === 'Cloud' && !policyAllowsCloud) throw new Error('Cloud AI is paused by the Remote Config policy.');
  if (choice === 'Hybrid' && !policyAllowsCloud) trace = { ...trace, cloudAllowed: false, mode: 'ONLY_ON_DEVICE' };
  const effective = trace.cloudAllowed ? choice : 'On-device';
  const language = routeLanguage(normalized);
  const model = createModel(effective, {
    maxOutputTokens: 7000,
    temperature: 0.25,
    responseMimeType: 'application/json',
    responseSchema: starterResponseSchema,
  }, language);
  const started = performance.now();
  if (effective !== 'Cloud') {
    const preparation = model.initializeDeviceModel();
    if (effective === 'On-device') {
      try { await preparation; } catch { throw new Error('BLOCKED: on-device unavailable; cloud fallback denied.'); }
    } else void preparation.catch(() => undefined);
  }
  const result = await model.generateContent(
    `Generate a small, accessible, static web starter project. Return exactly valid JSON matching {"files":[{"path":"index.html","content":"..."},{"path":"style.css","content":"..."},{"path":"app.js","content":"..."}]}. Include an engaging page, responsive styling and a small working interaction. Use only inline local logic and no external libraries, network requests, credentials, forms, eval, or dynamic imports. You may add manifest.webmanifest and service-worker.js for an installable offline starter, but do not claim it has been installed. Keep each file under 15 KB.${language.instruction ? ' ' + language.instruction : ''} User idea: ${normalized.slice(0, 1600)}`,
  );
  const text = result.response.text().trim();
  const source = result.response.inferenceSource;
  if (source !== 'on_device' && source !== 'in_cloud') throw new Error('Firebase AI Logic returned a response without an inference source.');
  if (!trace.cloudAllowed && source !== 'on_device') throw new Error('POLICY_VIOLATION: unexpected inference source');
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error('Gemini response was not valid JSON. Use the local starter or retry.'); }
  return {
    project: validateGeneratedProject(normalized, parsed),
    source,
    trace: { ...trace, language: language.tag, source, latencyMs: Math.round(performance.now() - started) },
  };
}

export async function prepareOnDeviceModel(onProgress?: (progress: number) => void): Promise<void> {
  await createModel('On-device').initializeDeviceModel(onProgress);
}

function isLocalModelFailure(error: unknown): boolean {
  const details: string[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current; depth += 1) {
    if (current instanceof Error) {
      details.push(current.name, current.message);
      current = (current as Error & { cause?: unknown }).cause;
    } else if (typeof current === 'object') {
      const record = current as { code?: unknown; message?: unknown; name?: unknown; cause?: unknown };
      details.push(String(record.name ?? ''), String(record.code ?? ''), String(record.message ?? ''));
      current = record.cause;
    } else {
      details.push(String(current));
      break;
    }
  }
  const detail = details.join(' ');
  return /(?:gemini nano|on[- ]device model|local model|prompt api|language model).{0,100}(?:unavailable|not available|unsupported|failed|failure|error|initiali[sz]ation)/i.test(detail)
    || /(?:unavailable|not available|unsupported|failed|failure|error|initiali[sz]ation).{0,100}(?:gemini nano|on[- ]device model|local model|prompt api|language model)/i.test(detail);
}

export async function generateBuildBrief(
  idea: string,
  choice: AIChoice,
  onModelProgress?: (progress: number) => void,
  label: PrivacyLabel = 'LOCAL_ONLY',
  onAutomaticFallback?: (event: AutomaticFallbackEvent) => void,
): Promise<BuildBrief> {
  let trace = route(idea, label, choice);
  // A consented but sensitive prompt is routed on-device; lack of consent is
  // a separate condition and blocks Cloud mode before any model is created.
  assertCloudConsent(choice, label === 'PUBLIC');
  const policyAllowsCloud = cloudAIEnabled();
  if (choice === 'Cloud' && !policyAllowsCloud) throw new Error('Cloud AI is paused by the Remote Config policy.');
  if (choice === 'Hybrid' && !policyAllowsCloud) trace = { ...trace, cloudAllowed: false, mode: 'ONLY_ON_DEVICE' };
  const effective = trace.cloudAllowed ? choice : 'On-device';
  const language = routeLanguage(idea);
  const model = createModel(effective, undefined, language);
  const started = performance.now();

  const request = `You are X, a practical product and software studio partner. Turn this rough idea into a clear, achievable project brief for a real audience. Include one primary user problem, a small first release, a testable success signal, and concrete next steps. Never claim to have created or run files. Return plain text with headings: Outcome, MVP, Build sequence, Risks. Keep it concise.${language.instruction ? '\n\n' + language.instruction : ''}

Idea:
${idea.trim().slice(0, 3000)}`;
  const canFallback = choice === 'Hybrid' && trace.cloudAllowed && policyAllowsCloud;
  let automaticFallback: AutomaticFallbackEvent | undefined;
  let result: Awaited<ReturnType<typeof model.generateContent>> | undefined;
  const announceFallback = (reason: string) => {
    automaticFallback = { label: 'Automatic Fallback', reason, source: 'in_cloud' };
    onAutomaticFallback?.(automaticFallback);
  };

  if (effective !== 'Cloud') {
    const preparation = model.initializeDeviceModel(onModelProgress);
    if (effective === 'On-device') {
      try { await preparation; } catch { throw new Error('BLOCKED: on-device unavailable; cloud fallback denied.'); }
    } else {
      try {
        await preparation;
      } catch (error) {
        if (!canFallback) throw error;
        announceFallback('Gemini Nano was unavailable during preparation; retrying with Firebase AI Logic cloud.');
        result = await createModel('Cloud', undefined, language).generateContent(request);
      }
    }
  }

  if (!result) {
    try {
      result = await model.generateContent(request);
    } catch (error) {
      if (!canFallback || !isLocalModelFailure(error)) throw error;
      announceFallback('Gemini Nano reported a local-model error; retrying with Firebase AI Logic cloud.');
      result = await createModel('Cloud', undefined, language).generateContent(request);
    }
  }
  const text = result.response.text().trim();
  const source = result.response.inferenceSource;
  if (!text) throw new Error('The model returned an empty response. Try a more specific idea.');
  if (source !== 'on_device' && source !== 'in_cloud') {
    throw new Error('Firebase AI Logic returned a response without an inference source.');
  }
  if (!trace.cloudAllowed && source !== 'on_device') throw new Error('POLICY_VIOLATION: unexpected inference source');
  if (!automaticFallback && canFallback && source === 'in_cloud') {
    announceFallback('Firebase AI Logic reported an in-cloud response for Hybrid mode.');
  }
  return { text, source, trace: { ...trace, language: language.tag, source, latencyMs: Math.round(performance.now() - started) }, automaticFallback };
}

/**
 * Local engine status for the UI: the direct Chrome Prompt API probe and the
 * Firebase on-device path (whose state is known only when a request runs).
 */
export async function probeLocalEngines(): Promise<LocalEngineStatus[]> {
  return [await probeChromePromptApi(), ...(await probeOnnxEngines()), firebaseOnDeviceStatus()];
}

/**
 * On-device-only build brief using the first usable local engine: the direct
 * Chrome Prompt API when the browser exposes it, otherwise the Firebase AI
 * Logic on-device path. No cloud request can happen here — the trace is
 * forced to LOCAL_ONLY regardless of the caller's label.
 */
export type OnDeviceStreamOptions = { onToken?: (chunk: string) => void; signal?: AbortSignal };

export async function generateBuildBriefOnDevice(
  idea: string,
  onModelProgress?: (progress: number) => void,
  label: PrivacyLabel = 'LOCAL_ONLY',
  stream: OnDeviceStreamOptions = {},
): Promise<BuildBrief> {
  const trace = route(idea, label, 'On-device');
  const language = routeLanguage(idea);
  const engine = pickLocalEngine([await probeChromePromptApi(), ...(await probeOnnxEngines()), firebaseOnDeviceStatus()], 'auto');
  if (engine === 'chrome-prompt-api') {
    const started = performance.now();
    const local = await generateLocalBrief({
      idea,
      instruction: language.instruction,
      languages: language.deviceLanguages,
      onProgress: onModelProgress,
    });
    return {
      text: local.text,
      source: 'on_device',
      trace: { ...trace, language: language.tag, source: 'on_device', latencyMs: Math.round(performance.now() - started) },
    };
  }
  if (engine === 'onnx-webgpu' || engine === 'onnx-wasm') {
    // ONNX model installed in this browser: run it locally, never the cloud.
    const modelId = await installedOnnxModel();
    if (!modelId) throw new Error('No ONNX model is installed.');
    const local = await generateOnnxBrief({
      idea,
      instruction: language.instruction,
      modelId,
      device: engine === 'onnx-webgpu' ? 'webgpu' : 'wasm',
      onToken: stream.onToken,
      signal: stream.signal,
    });
    return {
      text: local.text,
      source: 'on_device',
      trace: {
        ...trace,
        language: language.tag,
        source: 'on_device',
        latencyMs: local.latencyMs,
        metrics: { firstTokenMs: local.firstTokenMs, tokens: local.tokens, device: local.device },
      },
    };
  }
  return generateBuildBrief(idea, 'On-device', onModelProgress, label);
}
