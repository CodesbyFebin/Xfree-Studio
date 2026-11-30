import { fetchAndActivate, getBoolean, getRemoteConfig, getString, type RemoteConfig } from 'firebase/remote-config';
import { firebaseApp } from './firebaseApp';

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const ALLOWED_MODELS = new Set([DEFAULT_MODEL, 'gemini-3.8-flash']);
let remoteConfig: RemoteConfig | null = null;

if (firebaseApp) {
  try {
    remoteConfig = getRemoteConfig(firebaseApp);
    remoteConfig.defaultConfig = {
      cloud_ai_enabled: true,
      starter_generation_enabled: true,
      cloud_model: DEFAULT_MODEL,
    };
    // Remote Config is a public client policy surface. Never put secrets here.
    // The app keeps working from in-app defaults if fetch is unavailable.
    remoteConfig.settings.minimumFetchIntervalMillis = import.meta.env.DEV ? 0 : 12 * 60 * 60 * 1000;
  } catch {
    remoteConfig = null;
  }
}

export async function refreshRemotePolicy(): Promise<void> {
  if (!remoteConfig) return;
  try { await fetchAndActivate(remoteConfig); } catch { /* retain safe in-app defaults */ }
}

export function cloudAIEnabled(): boolean {
  return remoteConfig ? getBoolean(remoteConfig, 'cloud_ai_enabled') : true;
}

export function starterGenerationEnabled(): boolean {
  return remoteConfig ? getBoolean(remoteConfig, 'starter_generation_enabled') : true;
}

export function configuredCloudModel(): string {
  if (!remoteConfig) return DEFAULT_MODEL;
  const candidate = getString(remoteConfig, 'cloud_model');
  return ALLOWED_MODELS.has(candidate) ? candidate : DEFAULT_MODEL;
}
