import { describe, expect, it, vi } from "vitest";
import {
  createOfflineReadinessStore,
  type OfflineReadyRegistrationOptions,
  type OfflineServiceWorkerRegistration,
} from "./offlineReadiness";

describe("offline readiness", () => {
  it("shows ready only after the mocked service worker confirms precaching", () => {
    let registration: OfflineReadyRegistrationOptions | undefined;
    const mockedRegistration = vi.fn<OfflineServiceWorkerRegistration>((options) => {
      registration = options;
    });
    const store = createOfflineReadinessStore(mockedRegistration);

    expect(mockedRegistration).toHaveBeenCalledOnce();
    expect(registration?.immediate).toBe(true);
    expect(store.getSnapshot()).toBe(false);

    registration?.onOfflineReady();

    expect(store.getSnapshot()).toBe(true);
  });
});
