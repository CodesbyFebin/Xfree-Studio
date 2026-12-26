// Service-worker registration for the offline app shell (see public/sw.js and
// scripts/build-sw.mjs). Registration only happens in production builds: the
// Vite dev server serves unbundled modules and a cached shell would hide edits.

export type ApplyUpdate = () => void;

export interface PwaHandle {
  applyUpdate: ApplyUpdate;
  dispose: () => void;
}

/**
 * Registers /sw.js and calls `onUpdateAvailable` when a newer build has been
 * downloaded and is waiting. `applyUpdate()` lets the waiting worker take over
 * and reloads the page once it controls it.
 */
export function registerPwa(onUpdateAvailable: (applyUpdate: ApplyUpdate) => void): PwaHandle {
  const noop: PwaHandle = { applyUpdate: () => {}, dispose: () => {} };
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !import.meta.env.PROD) return noop;

  let registration: ServiceWorkerRegistration | undefined;
  let reloading = false;
  let disposed = false;

  const applyUpdate: ApplyUpdate = () => {
    registration?.waiting?.postMessage({ type: 'SKIP_WAITING' });
  };

  const onControllerChange = () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  };

  const watch = (reg: ServiceWorkerRegistration) => {
    const announceIfWaiting = () => {
      if (reg.waiting && navigator.serviceWorker.controller) onUpdateAvailable(applyUpdate);
    };
    announceIfWaiting();
    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) onUpdateAvailable(applyUpdate);
      });
    });
  };

  navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
  navigator.serviceWorker
    .register('/sw.js', { scope: '/' })
    .then((reg) => {
      if (disposed) return;
      registration = reg;
      watch(reg);
    })
    .catch(() => {
      // Registration fails on unsupported browsers, in private windows with
      // storage blocked, or on plain HTTP. The app keeps working online.
    });

  return {
    applyUpdate,
    dispose: () => {
      disposed = true;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    },
  };
}
