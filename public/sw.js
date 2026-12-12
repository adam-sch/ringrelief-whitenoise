/**
 * Service worker: keeps a copy of the app and every sound on the device, so the mixer
 * opens and plays with no connection to the server. See
 * docs/decisions/0006-offline-service-worker.md.
 *
 * Self-contained like the noise worklet: it can't import from src/.
 *
 * - Page loads and other small files: network first, so a new deploy shows up as soon
 *   as the server is reachable; the saved copy answers when it isn't.
 * - Build output under /_next/static/ (names carry a content hash) and sounds under
 *   /sounds/: saved copy first, network only on a miss.
 * - The page posts the list of files to keep ({ type: "cache", group, urls }); missing
 *   ones are downloaded and progress is posted back ({ type: "cache-progress", ... }).
 *
 * Bump CACHE_NAME to drop every saved file, e.g. after replacing a sound file in place.
 */

const CACHE_NAME = "ringrelief-v1";
const NETWORK_TIMEOUT_MS = 4000;
// Next.js sends Vary on router headers; a saved copy should answer regardless.
const MATCH = { ignoreVary: true };

self.addEventListener("install", (event) => {
  self.skipWaiting();
  // The page itself; everything else arrives through the page's "cache" message.
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.add("/"))
      .catch(() => {}),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }
  if (request.headers.has("range")) {
    return; // partial responses can't be cached; nothing in the app asks for them
  }
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/sounds/")) {
    event.respondWith(cacheFirst(request));
  } else if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, "/"));
  } else {
    event.respondWith(networkFirst(request));
  }
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data && data.type === "cache" && Array.isArray(data.urls)) {
    event.waitUntil(saveAll(data.urls, data.group, event.source));
  }
});

/** @param {Request} request */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(request, MATCH);
  if (saved) {
    return saved;
  }
  const response = await fetch(request);
  if (response.status === 200) {
    await cache.put(request, response.clone());
  }
  return response;
}

/**
 * Asks the network, but answers from the saved copy if the network fails or takes
 * longer than NETWORK_TIMEOUT_MS. A late network answer still refreshes the copy.
 *
 * @param {Request} request
 * @param {string} [cacheKey] where to save it; navigations all share "/"
 */
async function networkFirst(request, cacheKey) {
  const cache = await caches.open(CACHE_NAME);
  const key = cacheKey ?? request;
  const fromNetwork = fetch(request).then(async (response) => {
    if (response.status === 200) {
      await cache.put(key, response.clone());
    }
    return response;
  });
  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS));
  const first = await Promise.race([fromNetwork.catch(() => null), timeout]);
  if (first) {
    return first;
  }
  // Icons are linked with a ?hash query, so match the path alone as a fallback.
  const saved =
    (await cache.match(key, MATCH)) ?? (await cache.match(key, { ...MATCH, ignoreSearch: true }));
  return saved ?? fromNetwork;
}

/** URLs being downloaded right now, so two page loads don't fetch the same file twice. */
const inFlight = new Map();

/**
 * Downloads every URL that isn't saved yet, reporting progress to the page.
 *
 * @param {string[]} urls
 * @param {string} group echoed back so the page can tell its lists apart
 * @param {Client | null} client
 */
async function saveAll(urls, group, client) {
  const cache = await caches.open(CACHE_NAME);
  const total = urls.length;
  let saved = 0;
  let failed = 0;
  const report = () => client?.postMessage({ type: "cache-progress", group, saved, failed, total });
  report();

  const queue = [...urls];
  const worker = async () => {
    for (let url = queue.shift(); url !== undefined; url = queue.shift()) {
      const ok = await saveOne(cache, url);
      if (ok) {
        saved++;
      } else {
        failed++;
      }
      report();
    }
  };
  // A few at a time: fast enough, and leaves room for whatever the page is loading.
  await Promise.all([worker(), worker(), worker()]);
}

/**
 * @param {Cache} cache
 * @param {string} url
 * @returns {Promise<boolean>} whether the file is saved
 */
async function saveOne(cache, url) {
  if (await cache.match(url, MATCH)) {
    return true;
  }
  if (!inFlight.has(url)) {
    const pending = (async () => {
      try {
        const response = await fetch(url, { cache: "no-cache" });
        if (response.status !== 200) {
          return false;
        }
        await cache.put(url, response);
        return true;
      } catch {
        return false;
      }
    })().finally(() => inFlight.delete(url));
    inFlight.set(url, pending);
  }
  return inFlight.get(url);
}
