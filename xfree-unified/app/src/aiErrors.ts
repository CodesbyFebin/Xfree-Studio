export type InferenceFailureCategory =
  | 'consent'
  | 'unsupported'
  | 'app_check'
  | 'permission'
  | 'quota'
  | 'network'
  | 'provider'
  | 'timeout'
  | 'unknown';

export type ClassifiedAIError = { category: InferenceFailureCategory; message: string };

export function classifyAIError(error: unknown): ClassifiedAIError {
  const detail = error instanceof Error ? error.message : String(error);
  if (/CONSENT_REQUIRED/i.test(detail)) {
    return { category: 'consent', message: 'Cloud needs your consent for this prompt. No model request was sent.' };
  }
  if (/BLOCKED|unsupported|not supported|model unavailable|LanguageModel.*unavailable/i.test(detail)) {
    return { category: 'unsupported', message: 'Chrome’s on-device Gemini Nano is unavailable here. Use a supported desktop Chrome device, or choose Cloud and grant consent.' };
  }
  if (/App.?Check|reCAPTCHA|app.?check/i.test(detail)) {
    return { category: 'app_check', message: 'App Check could not verify this request. Check the registered domain and reCAPTCHA configuration.' };
  }
  if (/\b403\b|PERMISSION_DENIED|permission denied/i.test(detail)) {
    return { category: 'permission', message: 'Firebase denied this request. Check the AI Logic model and project permissions.' };
  }
  if (/\b429\b|RESOURCE_EXHAUSTED|quota exceeded|rate limit/i.test(detail)) {
    return { category: 'quota', message: 'The cloud model quota or rate limit was reached. Wait for it to reset, then retry with fresh consent.' };
  }
  if (/Failed to fetch|NetworkError|network request|offline|ERR_INTERNET|connection/i.test(detail)) {
    return { category: 'network', message: 'The AI request could not reach Firebase. Check the connection, then retry with fresh consent.' };
  }
  if (/\b503\b|UNAVAILABLE|service unavailable/i.test(detail)) {
    return { category: 'provider', message: 'Provider busy — this request did not complete. Wait a little, then retry manually with fresh cloud consent.' };
  }
  if (/DEADLINE_EXCEEDED|deadline|timeout|timed out/i.test(detail)) {
    return { category: 'timeout', message: 'The AI request timed out. Wait a little, then retry manually with fresh cloud consent.' };
  }
  return { category: 'unknown', message: 'The AI request failed. Check the selected mode and configuration, then retry manually.' };
}

export function userFacingAIError(error: unknown): string {
  return classifyAIError(error).message;
}
