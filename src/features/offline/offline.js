import { SOUNDS } from "@/data/sounds";
import { NOISE_WORKLET_URL } from "@/lib/audio/constants";

/** Every sound file, so all of them work offline. */
export const SOUND_URLS = Object.freeze(
  SOUNDS.filter((sound) => sound.kind === "recording").map((sound) => sound.url),
);

/**
 * Files the app needs besides its build output. The page itself isn't listed: the service
 * worker keeps it, and swaps in a new one only once everything it needs is saved.
 */
const SHELL_URLS = Object.freeze([
  NOISE_WORKLET_URL,
  "/manifest.webmanifest",
  "/icon.svg",
  "/apple-icon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
]);

/** Files downloaded at a time. */
const BATCH_SIZE = 3;

/**
 * All sounds together are more than 80 MB: nobody should pay for that without asking for it.
 * Browsers that can't tell (Safari, Firefox) say nothing here, and save as before.
 *
 * @param {{ saveData?: boolean, type?: string }} [connection] navigator.connection
 */
export const isMetered = (connection) =>
  connection?.saveData === true || connection?.type === "cellular";

/** How long the service worker gets to answer: a quick look-up, or a batch of downloads. */
const LOOKUP_TIMEOUT_MS = 10_000;
const SAVE_TIMEOUT_MS = 130_000;

/**
 * Build output (scripts, styles, fonts) this page has loaded.
 *
 * @param {Pick<Performance, "getEntriesByType">} performance
 * @param {string} origin
 * @returns {string[]}
 */
export function loadedAppFiles(performance, origin) {
  return buildFiles(
    performance.getEntriesByType("resource").map((entry) => entry.name),
    origin,
  );
}

/**
 * The scripts named in this page's HTML, including ones this browser skips
 * (`nomodule`). Their names carry a content hash, so together they identify the build.
 *
 * @param {Pick<Document, "scripts">} document
 * @param {string} origin
 * @returns {string[]}
 */
export function pageScripts(document, origin) {
  return buildFiles(Array.from(document.scripts, (script) => script.src).filter(Boolean), origin);
}

/**
 * @param {string[]} addresses
 * @param {string} origin
 */
function buildFiles(addresses, origin) {
  return addresses
    .map((address) => new URL(address))
    .filter((url) => url.origin === origin && url.pathname.startsWith("/_next/static/"))
    .map((url) => url.pathname + url.search);
}

/**
 * Sends the service worker a message with its own reply port, and waits for the answer.
 *
 * @param {Pick<ServiceWorker, "postMessage">} worker
 * @param {{ type: string }} message
 * @param {number} timeoutMs a service worker can be stopped, or be an older version that
 *   doesn't know the message; neither ever answers
 * @returns {Promise<any>}
 */
function ask(worker, message, timeoutMs) {
  return new Promise((resolve, reject) => {
    const { port1, port2 } = new MessageChannel();
    const timer = setTimeout(() => {
      port1.close();
      reject(new Error(`The service worker did not answer "${message.type}"`));
    }, timeoutMs);
    port1.onmessage = ({ data }) => {
      clearTimeout(timer);
      port1.close();
      if (data.error) {
        reject(new Error(data.error));
      } else {
        resolve(data);
      }
    };
    worker.postMessage(message, [port2]);
  });
}

/**
 * @typedef {object} OfflineProgress
 * @property {"saving" | "incomplete" | "waiting" | "ready"} status `ready` only when this very
 *   build and every sound are saved; `incomplete` when some files couldn't be downloaded;
 *   `waiting` when the sounds wait for a connection that isn't metered
 * @property {number} saved files on the device
 * @property {number} total
 */

/**
 * Registers the service worker and has it keep the app and every sound on the device.
 * Whatever is cut short is picked up again when the connection returns, when the app is
 * opened again, or when a new service worker takes over.
 *
 * @param {object} options
 * @param {ServiceWorkerContainer} options.serviceWorker
 * @param {Window} options.window
 * @param {string} options.origin
 * @param {() => Promise<unknown>} options.loadApp loads the parts of the app that load
 *   after the page, so their files are known and saved too
 * @param {(progress: OfflineProgress) => void} options.onProgress
 * @param {EventTarget & { saveData?: boolean, type?: string }} [options.connection] the sounds
 *   are saved only while it isn't metered; what is played comes over it in any case
 * @param {StorageManager} [options.storage] asked to keep the files even when space runs low
 * @returns {() => void} stops
 */
export function startOffline({
  serviceWorker,
  window,
  origin,
  loadApp,
  onProgress,
  connection,
  storage,
}) {
  const { document, performance } = window;
  let active = true;
  let running = false;
  let runAgain = false;
  let ready = false;

  async function saveEverything() {
    const registration =
      (await serviceWorker.register("/sw.js").catch(() => null)) ??
      (await serviceWorker.getRegistration());
    if (!registration) {
      return;
    }
    const { active: worker } = await serviceWorker.ready;
    await loadApp();
    await document.fonts?.ready;

    const scripts = pageScripts(document, origin);
    const app = [...new Set([...SHELL_URLS, ...scripts, ...loadedAppFiles(performance, origin)])];
    const urls = [...app, ...SOUND_URLS];
    const { missing } = await ask(worker, { type: "missing", urls }, LOOKUP_TIMEOUT_MS);
    let saved = urls.length - missing.length;
    const report = (status) => {
      if (active) onProgress({ status, saved, total: urls.length });
    };

    const sounds = new Set(SOUND_URLS);
    const isSound = (url) => sounds.has(url);
    const isWaiting = () => isMetered(connection) && missing.some(isSound);
    let appSaved = true;
    // The app itself first: it is small, and it is saved in any case.
    const queue = [...missing.filter((url) => !isSound(url)), ...missing.filter(isSound)];
    for (let start = 0; start < queue.length && active; start += BATCH_SIZE) {
      let batch = queue.slice(start, start + BATCH_SIZE);
      if (isMetered(connection)) batch = batch.filter((url) => !isSound(url));
      if (batch.length === 0) break;
      report("saving");
      try {
        const { failed } = await ask(worker, { type: "save", urls: batch }, SAVE_TIMEOUT_MS);
        saved += batch.length - failed.length;
        appSaved &&= failed.every(isSound);
      } catch {
        appSaved &&= batch.every(isSound);
        // The worker was stopped or replaced; a later run looks again.
      }
    }
    const adopt = { type: "adopt", scripts, app, sounds: [...SOUND_URLS] };
    if (saved < urls.length) {
      const waiting = isWaiting();
      report(waiting ? "waiting" : "incomplete");
      // The app opens offline already, with the sounds it makes itself. Older recordings stay
      // until the new ones are here.
      if (waiting && appSaved) await ask(worker, { ...adopt, keepOld: true }, LOOKUP_TIMEOUT_MS);
      return;
    }
    const { current } = await ask(worker, adopt, LOOKUP_TIMEOUT_MS);
    if (current) {
      ready = true;
      report("ready");
    }
  }

  async function run() {
    if (running) {
      runAgain = true;
      return;
    }
    running = true;
    do {
      runAgain = false;
      try {
        await saveEverything();
      } catch {
        // No offline copy this time; the app still works online.
      }
    } while (runAgain && active && !ready);
    running = false;
  }

  const retry = () => {
    if (!ready) run();
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") retry();
  };
  const onNewWorker = () => {
    ready = false;
    run();
  };
  window.addEventListener("online", retry);
  connection?.addEventListener?.("change", retry);
  document.addEventListener("visibilitychange", onVisible);
  serviceWorker.addEventListener("controllerchange", onNewWorker);

  run();
  storage?.persist?.().catch(() => {});

  return () => {
    active = false;
    window.removeEventListener("online", retry);
    connection?.removeEventListener?.("change", retry);
    document.removeEventListener("visibilitychange", onVisible);
    serviceWorker.removeEventListener("controllerchange", onNewWorker);
  };
}

/**
 * Short status for the header.
 *
 * @param {OfflineProgress} progress
 * @returns {string}
 */
export function offlineLabel({ status, saved, total }) {
  switch (status) {
    case "ready":
      return "Works offline";
    case "saving":
      return `Saving for offline: ${saved} of ${total}`;
    case "waiting":
      return "Offline once on Wi-Fi";
    default:
      return `Offline: ${saved} of ${total} saved`;
  }
}
