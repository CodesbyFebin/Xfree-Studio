import { getApps, initializeApp } from 'firebase/app';
import { getToken, initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from 'firebase/app-check';
import { config, firebaseEnabled, recaptchaSiteKey } from './firebaseConfig';

export const firebaseApp = firebaseEnabled ? getApps()[0] ?? initializeApp(config) : null;
const appCheckDebug = import.meta.env.DEV && import.meta.env.VITE_APPCHECK_DEBUG === 'true';

if (firebaseApp && recaptchaSiteKey && appCheckDebug && typeof self !== 'undefined') {
  Object.assign(self, { FIREBASE_APPCHECK_DEBUG_TOKEN: true });
}

export const appCheck: AppCheck | null = firebaseApp && recaptchaSiteKey
  ? initializeAppCheck(firebaseApp, {
    provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey),
    isTokenAutoRefreshEnabled: true,
  })
  : null;

export type AppCheckDiagnostic = 'available' | 'failed' | 'timed-out' | 'not-configured';

/** Checks provider/token acquisition only; never exposes or logs the token. */
export async function checkAppCheckToken(timeoutMs = 8_000): Promise<AppCheckDiagnostic> {
  if (!appCheck) return 'not-configured';

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      getToken(appCheck, true).then(result => result.token ? 'available' as const : 'failed' as const),
      new Promise<'timed-out'>(resolve => {
        timer = setTimeout(() => resolve('timed-out'), timeoutMs);
      }),
    ]);
  } catch {
    return 'failed';
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
