import { fetchAndActivate, getBoolean, getRemoteConfig, getString, type RemoteConfig } from 'firebase/remote-config';
import { firebaseApp } from './firebaseApp';
import {
  CLOSED_POLICY,
  DEFAULT_CLOUD_MODEL,
  evaluateCloudPolicy,
  type CloudPolicy,
  type RawPolicyValues,
} from './policy';

// Remote Config is a public client policy surface: never put secrets here.
// Fail-closed behaviour lives in policy.ts: the client starts closed and only
// opens after a successful fetch confirms the policy. `refreshRemotePolicy()`
// is the explicit recovery path — it is called at startup and by the
// "Retry policy" control in the workspace.

let remoteConfig: RemoteConfig | null = null;
let confirmedValues: RawPolicyValues | null = null;
let confirmedAt: number | null = null;
let notConfiguredReason: string | null = null;

const listeners = new Set<(policy: CloudPolicy) => void>();

if (firebaseApp) {
  try {
    remoteConfig = getRemoteConfig(firebaseApp);
    remoteConfig.defaultConfig = {
      // Fail closed: these defaults apply when the template is missing or the
      // fetch never succeeded.
      cloud_ai_enabled: false,
      starter_generation_enabled: true,
      cloud_model: DEFAULT_CLOUD_MODEL,
    };
    remoteConfig.settings.minimumFetchIntervalMillis = import.meta.env.DEV ? 0 : 12 * 60 * 60 * 1000;
  } catch {
    remoteConfig = null;
    notConfiguredReason = 'Remote Config is unavailable in this build, so cloud AI stays closed.';
  }
} else {
  notConfiguredReason = 'Firebase is not configured in this build, so cloud AI stays closed.';
}

function currentPolicy(): CloudPolicy {
  if (notConfiguredReason) return { ...CLOSED_POLICY, reason: notConfiguredReason };
  return evaluateCloudPolicy(confirmedValues, confirmedAt, Date.now());
}

function publish(): CloudPolicy {
  const policy = currentPolicy();
  for (const listener of listeners) listener(policy);
  return policy;
}

export function getCloudPolicy(): CloudPolicy {
  return currentPolicy();
}

export function subscribeCloudPolicy(listener: (policy: CloudPolicy) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Fetches the Remote Config policy and publishes the result. Any failure
 * closes the policy again; the caller can show the reason and retry.
 */
export async function refreshRemotePolicy(): Promise<CloudPolicy> {
  if (!remoteConfig) return publish();
  try {
    await fetchAndActivate(remoteConfig);
    confirmedValues = {
      cloud_ai_enabled: getBoolean(remoteConfig, 'cloud_ai_enabled'),
      starter_generation_enabled: getBoolean(remoteConfig, 'starter_generation_enabled'),
      cloud_model: getString(remoteConfig, 'cloud_model'),
    };
    confirmedAt = Date.now();
  } catch {
    confirmedValues = null;
    confirmedAt = null;
  }
  return publish();
}

export function cloudAIEnabled(): boolean {
  return currentPolicy().cloudAIEnabled;
}

export function starterGenerationEnabled(): boolean {
  return currentPolicy().starterGenerationEnabled;
}

export function configuredCloudModel(): string {
  return currentPolicy().cloudModel;
}
