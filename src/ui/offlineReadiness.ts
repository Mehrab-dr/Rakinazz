import { registerSW } from "virtual:pwa-register";

export interface OfflineReadyRegistrationOptions {
  readonly immediate: true;
  readonly onOfflineReady: () => void;
}

export type OfflineServiceWorkerRegistration = (
  options: OfflineReadyRegistrationOptions,
) => unknown;

export function createOfflineReadinessStore(
  registerServiceWorker: OfflineServiceWorkerRegistration,
) {
  let offlineReady = false;
  const listeners = new Set<() => void>();

  registerServiceWorker({
    immediate: true,
    onOfflineReady() {
      if (offlineReady) {
        return;
      }
      offlineReady = true;
      for (const listener of listeners) {
        listener();
      }
    },
  });

  return {
    getSnapshot: () => offlineReady,
    getServerSnapshot: () => false,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const offlineReadinessStore = createOfflineReadinessStore((options) => {
  if (typeof window !== "undefined") {
    registerSW(options);
  }
});
