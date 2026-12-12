import { SOUNDS } from "@/data/sounds";
import { NOISE_WORKLET_URL } from "@/lib/audio/constants";

/** Every sound file, so all of them work offline. */
export const SOUND_URLS = Object.freeze(
  SOUNDS.filter((sound) => sound.kind === "recording").map((sound) => sound.url),
);

/** Files the page needs besides its build output, which `loadedAppFiles` finds. */
const SHELL_URLS = Object.freeze([
  "/",
  NOISE_WORKLET_URL,
  "/manifest.webmanifest",
  "/icon.svg",
  "/apple-icon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
]);

/**
 * Build output (scripts, styles, fonts) this page has already loaded. On the first
 * visit those loads happen before the service worker exists, so it has to be told.
 *
 * @param {Pick<Performance, "getEntriesByType">} performance
 * @param {string} origin
 * @returns {string[]}
 */
export function loadedAppFiles(performance, origin) {
  return performance
    .getEntriesByType("resource")
    .map((entry) => new URL(entry.name))
    .filter((url) => url.origin === origin && url.pathname.startsWith("/_next/static/"))
    .map((url) => url.pathname + url.search);
}

/**
 * @typedef {{ saved: number, failed: number, total: number }} OfflineProgress
 * `saved + failed === total` once the service worker has tried every sound.
 */

/**
 * Registers the service worker and asks it to keep the app and every sound on the
 * device. Reports progress of the sounds only; the app files are small.
 *
 * @param {object} options
 * @param {ServiceWorkerContainer} options.serviceWorker
 * @param {Pick<Performance, "getEntriesByType">} options.performance
 * @param {string} options.origin
 * @param {(progress: OfflineProgress) => void} options.onProgress
 * @param {StorageManager} [options.storage] asked to keep the files even when space runs low
 * @returns {() => void} stops reporting progress
 */
export function startOffline({ serviceWorker, performance, origin, onProgress, storage }) {
  let active = true;
  /** @param {MessageEvent} event */
  const onMessage = (event) => {
    const data = event.data;
    if (active && data?.type === "cache-progress" && data.group === "sounds") {
      onProgress({ saved: data.saved, failed: data.failed, total: data.total });
    }
  };
  serviceWorker.addEventListener("message", onMessage);
  // Messages from the service worker wait until the page starts listening for them.
  serviceWorker.startMessages();

  serviceWorker
    .register("/sw.js")
    .then(() => serviceWorker.ready)
    .then((registration) => {
      if (!active) {
        return;
      }
      const worker = registration.active;
      worker?.postMessage({
        type: "cache",
        group: "app",
        urls: [...SHELL_URLS, ...loadedAppFiles(performance, origin)],
      });
      worker?.postMessage({ type: "cache", group: "sounds", urls: [...SOUND_URLS] });
    })
    .catch(() => {
      // No offline copy this time; the app still works online.
    });
  storage?.persist?.().catch(() => {});

  return () => {
    active = false;
    serviceWorker.removeEventListener("message", onMessage);
  };
}

/**
 * Short status for the header.
 *
 * @param {OfflineProgress} progress
 * @returns {string}
 */
export function offlineLabel({ saved, failed, total }) {
  if (saved === total) {
    return "Works offline";
  }
  if (saved + failed < total) {
    return `Saving for offline: ${saved} of ${total}`;
  }
  return `Offline: ${saved} of ${total} saved`;
}
