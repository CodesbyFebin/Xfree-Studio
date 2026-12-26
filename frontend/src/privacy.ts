export type PrivacyLabel = 'PUBLIC' | 'INTERNAL' | 'LOCAL_ONLY' | 'TAINTED';
export type SensitiveCategory = 'credential' | 'token' | 'payment-card' | 'government-id' | 'restricted-label';
export type RoutingTrace = {
  label: PrivacyLabel;
  cloudAllowed: boolean;
  complexity: 'DIRECT' | 'MULTI_STEP';
  mode: string;
  /** Categories that promoted the prompt to local-only, when any. */
  sensitivity?: SensitiveCategory[];
  /** Detected prompt language (BCP-47 tag) used for inference routing. */
  language?: string;
  /** Local-engine metrics recorded with the trace (ONNX path). */
  metrics?: { firstTokenMs?: number | null; tokens?: number; device?: string };
  source?: string;
  latencyMs?: number;
};
export type InferenceChoice = 'Hybrid' | 'On-device' | 'Cloud';

export type DetectionResult = { detected: boolean; categories: SensitiveCategory[] };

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

// --- Sensitive-content detection -------------------------------------------------
// Heuristic, client-side pattern matching. It only ever promotes a prompt to
// LOCAL_ONLY; it never declassifies one. It is not a data-loss-prevention
// system: obfuscated, encoded or paraphrased secrets can slip past it, and a
// prompt without a match is not proof that the text is safe to send.

const VALUE = String.raw`(?<value>\S+)`;

/** credential = "<value>" / "token: <value>" style assignments. */
const ASSIGNMENT = new RegExp(
  String.raw`\b(?:password|passwd|passphrase|pass code|api[_ -]?key|access[_ -]?token|refresh[_ -]?token|client[_ -]?secret|secret[_ -]?key|private[_ -]?key|authorization|bearer|token|credential|pin|otp|one[- ]time (?:code|password)|cvv|cvc|seed phrase|recovery phrase|mnemonic)\s*(?:[:=]|is\b|are\b)\s*${VALUE}`,
  'i',
);

/** Natural-language possession: "my github password is hunter2", "here is our api key abc123". */
const NATURAL_LANGUAGE = new RegExp(
  String.raw`\b(?:my|our|the|this|these|your|their|his|her|a|an|here(?:'s| is)|following)\s+(?:[\w'-]+\s+){0,3}(?:password|passphrase|pass code|api[_ -]?key|access[_ -]?token|refresh[_ -]?token|client[_ -]?secret|secret[_ -]?key|private[_ -]?key|token|pin|otp|one[- ]time (?:code|password)|cvv|cvc|credentials?|login|secret)\s*(?:is\b|are\b|was\b|were\b|[:=]|->|=>)\s*${VALUE}`,
  'i',
);

/** Imperative hand-over: "use this token abc123", "take my key ...". */
const HAND_OVER = new RegExp(
  String.raw`\b(?:use|take|try|here is|here are|here's)\s+(?:this|these|my|our|the)\s+(?:[\w'-]+\s+){0,2}(?:password|passphrase|api[_ -]?key|token|secret|private[_ -]?key|credentials?|pin|otp|cvv)\s*[:=]?\s+${VALUE}`,
  'i',
);

/** Values that read as an ordinary predicate, not a secret ("the password is hashed"). */
const ORDINARY_VALUES = new Set([
  'hashed', 'hashing', 'validated', 'encrypted', 'stored', 'required', 'mandatory', 'missing', 'wrong', 'correct',
  'invalid', 'valid', 'shown', 'hidden', 'visible', 'sent', 'never', 'not', 'only', 'used', 'checked', 'verified',
  'empty', 'strong', 'weak', 'optional', 'disabled', 'enabled', 'reset', 'changed', 'rotated', 'leaked', 'exposed',
  'managed', 'generated', 'handled', 'passed', 'read', 'written', 'kept', 'a', 'an', 'the', 'this', 'that', 'it',
  'in', 'to', 'for', 'with', 'when', 'if', 'from', 'as', 'on', 'at', 'by', 'into', 'over', 'per',
]);

function mentionsCredential(text: string): boolean {
  for (const pattern of [ASSIGNMENT, NATURAL_LANGUAGE, HAND_OVER]) {
    const match = pattern.exec(text);
    if (!match) continue;
    const value = (match.groups?.value || '').replace(/^["'`([\]]+|["'`.,;:!?)\]]+$/g, '').toLowerCase();
    if (value && !ORDINARY_VALUES.has(value)) return true;
  }
  return false;
}

const TOKEN_PATTERNS: RegExp[] = [
  /\bBearer\s+[A-Za-z0-9._~+/-]{8,}/i,
  /\b(?:ghp_|gho_|ghu_|ghs_|ghr_|github_pat_)[A-Za-z0-9_]+/,
  /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]+/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bASIA[0-9A-Z]{16}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]+/,
  /\bAIza[0-9A-Za-z_-]{30,}\b/,
  /\bya29\.[0-9A-Za-z_-]+/,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bssh-(?:rsa|ed25519|dss)\s+[A-Za-z0-9+/=]{20,}/,
];

const RESTRICTED_LABEL = /\bLOCAL_ONLY\b/;

const AADHAAR = /(?<!\d)\d{4}[ -]?\d{4}[ -]?\d{4}(?!\d)/;
const PAN = /\b[A-Z]{5}\d{4}[A-Z]\b/;

function luhnValid(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let value = digits.charCodeAt(i) - 48;
    if (double) {
      value *= 2;
      if (value > 9) value -= 9;
    }
    sum += value;
    double = !double;
  }
  return sum % 10 === 0;
}

function hasPaymentCard(input: string): boolean {
  const candidates = input.match(/(?<!\d)(?:\d[ -]?){13,19}(?!\d)/g) || [];
  for (const candidate of candidates) {
    const digits = candidate.replace(/\D/g, '');
    if (digits.length >= 13 && digits.length <= 19 && luhnValid(digits)) return true;
  }
  return false;
}

function hasGovernmentId(input: string): boolean {
  // Aadhaar is a 12-digit number; reject 12-digit runs that are part of a longer number.
  return AADHAAR.test(input) || PAN.test(input);
}

/**
 * Reports which sensitive categories a prompt contains. Detection is additive:
 * the caller uses it only to restrict routing.
 */
export function detectSensitive(input: string): DetectionResult {
  const categories: SensitiveCategory[] = [];
  const text = input || '';
  if (mentionsCredential(text)) categories.push('credential');
  if (TOKEN_PATTERNS.some((pattern) => pattern.test(text))) categories.push('token');
  if (hasPaymentCard(text)) categories.push('payment-card');
  if (hasGovernmentId(text)) categories.push('government-id');
  if (RESTRICTED_LABEL.test(text)) categories.push('restricted-label');
  return { detected: categories.length > 0, categories };
}

export function route(input: string, label: PrivacyLabel, choice: InferenceChoice): RoutingTrace {
  // Detection can only promote restrictions; INTERNAL has no declassification path in this MVP.
  const detection = detectSensitive(input);
  const detected = detection.detected;
  const effective = detected || choice === 'On-device' ? 'LOCAL_ONLY' : label;
  const cloudAllowed = effective === 'PUBLIC';
  const complexity = /\b(search|compare|research|find|tool)\b|\band then\b/i.test(input) || input.length > 800 ? 'MULTI_STEP' : 'DIRECT';
  // Hybrid always prefers the on-device model. Complexity stays in the receipt
  // for transparency, but it must not silently change the selected preference.
  return {
    label: effective,
    cloudAllowed,
    complexity,
    mode: !cloudAllowed ? 'ONLY_ON_DEVICE' : choice === 'Cloud' ? 'ONLY_IN_CLOUD' : 'PREFER_ON_DEVICE',
    ...(detection.categories.length ? { sensitivity: detection.categories } : {}),
  };
}
