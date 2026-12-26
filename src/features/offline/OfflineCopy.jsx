"use client";

import { useEffect } from "react";
import { startOffline } from "./offline";

/**
 * Registers the service worker that keeps the app and every sound on the device. It shows
 * nothing: how far it has got stands on the root element (`data-offline`), for the browser
 * tests. Production only: in development a service worker would serve stale files between edits.
 *
 * @param {{ enabled?: boolean }} props `enabled` is for tests
 */
export function OfflineCopy({ enabled = process.env.NODE_ENV === "production" }) {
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
      connection: navigator.connection,
      onProgress: ({ status }) => {
        document.documentElement.dataset.offline = status;
      },
    });
  }, [enabled]);

  return null;
}
