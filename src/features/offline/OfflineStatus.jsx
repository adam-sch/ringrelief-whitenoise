"use client";

import { useEffect, useState } from "react";
import { offlineLabel, startOffline } from "./offline";

/**
 * Registers the service worker that keeps the app and every sound on the device, and
 * shows how far it has got. Production only: in development a service worker would
 * serve stale files between edits.
 *
 * @param {{ enabled?: boolean }} props `enabled` is for tests
 */
export function OfflineStatus({ enabled = process.env.NODE_ENV === "production" }) {
  /** @type {[import("./offline").OfflineProgress | null, Function]} */
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    if (!enabled || !("serviceWorker" in navigator)) {
      return;
    }
    return startOffline({
      serviceWorker: navigator.serviceWorker,
      window,
      origin: location.origin,
      // The mixer loads after the page (see ClientMixer), so its files need naming too.
      loadApp: () => import("@/features/mixer/Mixer"),
      storage: navigator.storage,
      onProgress: setProgress,
    });
  }, [enabled]);

  if (!progress) {
    return null;
  }
  return (
    <p role="status" className="ml-auto text-xs text-muted">
      {offlineLabel(progress)}
    </p>
  );
}
