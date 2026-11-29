import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
} from 'firebase/ai';
import { firebaseApp } from './firebaseApp';
import { firebaseAppCheckReady } from './firebaseConfig';

export type AIChoice = 'Hybrid' | 'On-device' | 'Cloud';
export type InferenceSource = 'on_device' | 'in_cloud';
export type BuildBrief = { text: string; source: InferenceSource; trace: RoutingTrace };
import { route, type RoutingTrace, type PrivacyLabel } from './privacy';

export const FIREBASE_AI_CLOUD_MODEL = 'gemini-3.5-flash-lite';

export function userFacingAIError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/\b503\b|DEADLINE_EXCEEDED|deadline expired|timeout has expired/i.test(message)) {
    return 'Provider busy — this request did not complete. Wait a little, then retry manually with fresh cloud consent.';
  }
  if (/\b429\b|RESOURCE_EXHAUSTED|quota exceeded|rate limit/i.test(message)) {
    return 'The cloud model quota or rate limit was reached. Wait for it to reset, then retry with fresh cloud consent.';
  }
  if (/\b403\b|PERMISSION_DENIED|App Check|reCAPTCHA/i.test(message)) {
    return 'Firebase rejected this request. Check App Check and Firebase AI Logic configuration, then retry with fresh cloud consent.';
  }
  return message;
}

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

function createModel(choice: AIChoice) {
  if (!ai) throw new Error('Add the Firebase web config and App Check site key to enable AI.');
  return getGenerativeModel(ai, {
    mode: modeByChoice[choice],
    inCloudParams: {
      model: FIREBASE_AI_CLOUD_MODEL,
      generationConfig: { maxOutputTokens: 700, temperature: 0.45 },
    },
    onDeviceParams: {
      createOptions: {
        expectedInputs: [{ type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
        initialPrompts: [{
          role: 'system',
          content: [{
            type: 'text',
            value: 'You are X, a practical product and software studio partner. Turn rough ideas into clear, achievable project briefs. Be specific, concise, and honest. Never say you created or ran files. Return plain text with headings: Outcome, MVP, Build sequence, Risks. Keep the response under 220 words.',
          }],
        }],
      },
    },
  });
}

export async function prepareOnDeviceModel(onProgress?: (progress: number) => void): Promise<void> {
  await createModel('On-device').initializeDeviceModel(onProgress);
}

export async function generateBuildBrief(
  idea: string,
  choice: AIChoice,
  onModelProgress?: (progress: number) => void,
  label: PrivacyLabel = 'LOCAL_ONLY',
): Promise<BuildBrief> {
  const trace = route(idea, label, choice);
  const effective = trace.cloudAllowed ? choice : 'On-device';
  const model = createModel(effective);
  const started = performance.now();

  if (effective !== 'Cloud') {
    const preparation = model.initializeDeviceModel(onModelProgress);
    if (effective === 'On-device') {
      try { await preparation; } catch { throw new Error('BLOCKED: on-device unavailable; cloud fallback denied.'); }
    }
    else void preparation.catch(() => undefined);
  }

  const result = await model.generateContent(
    `You are X, a practical product and software studio partner. Turn this rough idea into a clear, achievable project brief for a real audience. Include one primary user problem, a small first release, a testable success signal, and concrete next steps. Never claim to have created or run files. Return plain text with headings: Outcome, MVP, Build sequence, Risks. Keep it concise.\n\nIdea:\n${idea.trim().slice(0, 3000)}`,
  );
  const text = result.response.text().trim();
  const source = result.response.inferenceSource;
  if (!text) throw new Error('The model returned an empty response. Try a more specific idea.');
  if (source !== 'on_device' && source !== 'in_cloud') {
    throw new Error('Firebase AI Logic returned a response without an inference source.');
  }
  if (!trace.cloudAllowed && source !== 'on_device') throw new Error('POLICY_VIOLATION: unexpected inference source');
  return { text, source, trace: { ...trace, source, latencyMs: Math.round(performance.now() - started) } };
}
