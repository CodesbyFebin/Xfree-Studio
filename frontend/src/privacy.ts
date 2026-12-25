export type PrivacyLabel = 'PUBLIC' | 'INTERNAL' | 'LOCAL_ONLY' | 'TAINTED';
export type RoutingTrace = { label: PrivacyLabel; cloudAllowed: boolean; complexity: 'DIRECT' | 'MULTI_STEP'; mode: string; source?: string; latencyMs?: number };
export type InferenceChoice = 'Hybrid' | 'On-device' | 'Cloud';

export function assertCloudConsent(choice: InferenceChoice, hasConsent: boolean): void {
  if (choice === 'Cloud' && !hasConsent) {
    throw new Error('CONSENT_REQUIRED');
  }
}

export function join(labels: readonly PrivacyLabel[]): PrivacyLabel {
  if (!labels.length) return 'LOCAL_ONLY';
  if (labels.some(l => l === 'LOCAL_ONLY' || l === 'TAINTED')) return 'TAINTED';
  return labels.includes('INTERNAL') ? 'INTERNAL' : 'PUBLIC';
}
export function route(input: string, label: PrivacyLabel, choice: InferenceChoice): RoutingTrace {
  // Detection can only promote restrictions; INTERNAL has no declassification path in this MVP.
  const detected = /\bBearer\s+[A-Za-z0-9._~+/-]{8,}|\b(?:access[_ -]?token|refresh[_ -]?token|client[_ -]?secret|authorization|passwd|secret)\s*[:=]|\b(?:ghp_|github_pat_|sk_live_|sk_test_)[A-Za-z0-9_]+|LOCAL_ONLY|\b\d{3}-\d{2}-\d{4}\b|password\s*[:=]|api[_ -]?key\s*[:=]|-----BEGIN .*PRIVATE KEY-----/i.test(input);
  const effective = detected || choice === 'On-device' ? 'LOCAL_ONLY' : label;
  const cloudAllowed = effective === 'PUBLIC';
  const complexity = /\b(search|compare|research|find|tool)\b|\band then\b/i.test(input) || input.length > 800 ? 'MULTI_STEP' : 'DIRECT';
  // Hybrid always prefers the on-device model. Complexity stays in the receipt
  // for transparency, but it must not silently change the selected preference.
  return { label: effective, cloudAllowed, complexity, mode: !cloudAllowed ? 'ONLY_ON_DEVICE' : choice === 'Cloud' ? 'ONLY_IN_CLOUD' : 'PREFER_ON_DEVICE' };
}
