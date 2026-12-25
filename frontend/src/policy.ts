// Cloud AI policy — pure, testable.
//
// The client starts CLOSED: until a Remote Config fetch has confirmed the
// policy, cloud AI is off and Hybrid cannot fall back to the cloud. A
// confirmed policy expires after POLICY_MAX_AGE_MS, after which the client is
// closed again until a fresh fetch succeeds. That makes a Remote Config outage
// or a missing template a "no cloud" state rather than an implicit "allow".
//
// This is a client-side UX boundary. It cannot protect a backend by itself:
// App Check enforcement at Firebase AI Logic remains the server-side boundary.

export const DEFAULT_CLOUD_MODEL = 'gemini-3.5-flash-lite';
export const ALLOWED_CLOUD_MODELS = new Set([DEFAULT_CLOUD_MODEL, 'gemini-3.8-flash']);
export const POLICY_MAX_AGE_MS = 12 * 60 * 60 * 1000;

export type CloudPolicySource = 'remote' | 'closed';

export type CloudPolicy = {
  cloudAIEnabled: boolean;
  starterGenerationEnabled: boolean;
  cloudModel: string;
  source: CloudPolicySource;
  confirmedAt: number | null;
  reason: string;
};

export type RawPolicyValues = {
  cloud_ai_enabled: boolean;
  starter_generation_enabled: boolean;
  cloud_model: string;
};

/** Values the client uses when no fetch has been confirmed. Cloud stays off. */
export const CLOSED_POLICY: CloudPolicy = {
  cloudAIEnabled: false,
  starterGenerationEnabled: true,
  cloudModel: DEFAULT_CLOUD_MODEL,
  source: 'closed',
  confirmedAt: null,
  reason: 'Cloud AI stays off until the Remote Config policy is fetched and confirmed.',
};

export function evaluateCloudPolicy(
  values: RawPolicyValues | null,
  confirmedAt: number | null,
  now: number,
  maxAgeMs: number = POLICY_MAX_AGE_MS,
): CloudPolicy {
  if (!values || confirmedAt === null) return CLOSED_POLICY;
  if (now - confirmedAt > maxAgeMs) {
    return {
      ...CLOSED_POLICY,
      confirmedAt,
      reason: 'The Remote Config policy is stale. Reconnect and fetch the policy again to re-enable cloud AI.',
    };
  }
  const cloudModel = ALLOWED_CLOUD_MODELS.has(values.cloud_model) ? values.cloud_model : DEFAULT_CLOUD_MODEL;
  const cloudAIEnabled = values.cloud_ai_enabled === true;
  return {
    cloudAIEnabled,
    starterGenerationEnabled: values.starter_generation_enabled === true,
    cloudModel,
    source: 'remote',
    confirmedAt,
    reason: cloudAIEnabled
      ? 'Cloud AI is allowed by the fetched Remote Config policy.'
      : 'Cloud AI is paused by the fetched Remote Config policy.',
  };
}
