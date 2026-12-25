/**
 * Service worker: keeps a copy of the app and every sound on the device, so the mixer
 * opens and plays with no connection to the server. See
 * docs/decisions/0006-offline-service-worker.md.
 *
 * Self-contained like the noise worklet: it can't import from src/. The page
 * (src/features/offline/offline.js) decides what to save and asks for it in small steps,
 * each answered on the message's own port:
 *
 * - { type: "missing", urls } → { missing }: which of them aren't saved yet
 * - { type: "save", urls } → { failed }: downloads the ones that aren't saved
 * - { type: "adopt", scripts, app, sounds, keepOld } → { current }: makes the newest page the
 *   one that opens offline, if it is the build this page runs, and drops files no longer used,
 *   except old sounds if `keepOld` is set
 *
 * How requests are answered:
 *
 * - The page: network first, so a deploy shows up as soon as the server is reachable. The
 *   saved page answers when the server is down, slow or returns an error.
 * - Build output, sounds and the worklet: saved copy first. Their addresses change with
 *   their content (a hash in the name, or ?v=), so a saved copy is never out of date.
 * - Icons and the manifest: network first, saved copy as the fallback.
 */

const CACHE_NAME = "ringrelief-v1";
/** The page that opens offline. Only replaced once everything it needs is saved. */
const PAGE = "/";
/** The newest page from the server, waiting to be adopted. Not a real address. */
const NEXT_PAGE = "/__next-page";
const PAGE_TIMEOUT_MS = 4000;
const DOWNLOAD_TIMEOUT_MS = 120_000;
// Next.js sends Vary on router headers; a saved copy should answer regardless.
const MATCH = { ignoreVary: true };
const VERSIONED = ["/_next/static/", "/sounds/", "/worklets/"];
/** Icons (/icon.svg, /icons/...) and the manifest. Anything else isn't ours to keep. */
const UNVERSIONED = ["/icon", "/apple-icon", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    (async () => {
      const response = await fetch(PAGE, { cache: "no-cache" });
      if (response.status === 200) {
        await (await caches.open(CACHE_NAME)).put(NEXT_PAGE, response);
      }
    })().catch(() => {}),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    request.headers.has("range") // partial responses can't be saved; nothing asks for them
  ) {
    return;
  }
  if (VERSIONED.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(savedFirst(event));
  } else if (request.mode === "navigate") {
    if (url.pathname === PAGE) {
      event.respondWith(openPage(event));
    }
  } else if (UNVERSIONED.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(networkFirst(event, url.pathname));
  }
});

self.addEventListener("message", (event) => {
  const port = event.ports[0];
  const answer = { missing, save, adopt }[event.data?.type];
  if (port && answer) {
    event.waitUntil(
      answer(event.data).then(
        (result) => port.postMessage(result),
        (error) => port.postMessage({ error: String(error) }),
      ),
    );
  }
});

/**
 * Saves a copy without holding up the response. Failing to save (a full disk) must never
 * break a page or a sound that did arrive.
 */
function keep(event, cache, key, response) {
  if (response.status === 200) {
    event.waitUntil(cache.put(key, response.clone()).catch(() => {}));
  }
}

async function savedFirst(event) {
  const { request } = event;
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(request, MATCH);
  if (saved) {
    return saved;
  }
  try {
    const response = await fetch(request);
    keep(event, cache, request, response);
    return response;
  } catch (error) {
    // Offline with only another version of the file: better than nothing.
    const other = await cache.match(request, { ...MATCH, ignoreSearch: true });
    if (other) {
      return other;
    }
    throw error;
  }
}

/** @param {string} path icons are linked with a ?hash query; one copy per path is enough */
async function networkFirst(event, path) {
  const cache = await caches.open(CACHE_NAME);
  const fallback = () => cache.match(path, MATCH);
  try {
    const response = await fetch(event.request);
    keep(event, cache, path, response);
    return response.status >= 500 ? ((await fallback()) ?? response) : response;
  } catch (error) {
    const saved = await fallback();
    if (saved) {
      return saved;
    }
    throw error;
  }
}

/** The page from the server, or the saved one if the server is down, failing or slow. */
async function openPage(event) {
  const cache = await caches.open(CACHE_NAME);
  const fromServer = fetch(event.request).then((response) => {
    // Not saved as PAGE yet: until its scripts are saved too, it couldn't open offline.
    keep(event, cache, NEXT_PAGE, response);
    return response;
  });
  event.waitUntil(fromServer.catch(() => {})); // a late answer still counts as the next page
  const timeout = new Promise((resolve) => setTimeout(resolve, PAGE_TIMEOUT_MS));
  const response = await Promise.race([fromServer.catch(() => null), timeout]);
  if (response?.status === 200) {
    return response;
  }
  return (await cache.match(PAGE, MATCH)) ?? response ?? fromServer;
}

/** @param {{ urls: string[] }} message */
async function missing({ urls }) {
  const cache = await caches.open(CACHE_NAME);
  const saved = await Promise.all(urls.map((url) => cache.match(url, MATCH)));
  return { missing: urls.filter((_, index) => !saved[index]) };
}

/** @param {{ urls: string[] }} message */
async function save({ urls }) {
  const cache = await caches.open(CACHE_NAME);
  const saved = await Promise.all(urls.map((url) => saveOne(cache, url)));
  return { failed: urls.filter((_, index) => !saved[index]) };
}

/** URLs being downloaded right now, so two tabs don't fetch the same file twice. */
const inFlight = new Map();

/** @returns {Promise<boolean>} whether the file is saved */
async function saveOne(cache, url) {
  if (await cache.match(url, MATCH)) {
    return true;
  }
  if (!inFlight.has(url)) {
    const saving = reuseSavedCopy(cache, url)
      .then((reused) => reused || download(cache, url))
      .catch(() => false)
      .finally(() => inFlight.delete(url));
    inFlight.set(url, saving);
  }
  return inFlight.get(url);
}

/** @returns {Promise<boolean>} whether the file arrived and is saved */
async function download(cache, url) {
  const response = await fetch(url, {
    cache: "no-cache",
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (response.status !== 200) {
    return false;
  }
  await cache.put(url, response);
  return true;
}

/**
 * A copy saved under another version, or before addresses had versions, may hold the same
 * content. `v` starts the file's SHA-256, so that can be checked instead of downloading
 * the file again.
 *
 * @returns {Promise<boolean>} whether such a copy was found and saved under `url`
 */
async function reuseSavedCopy(cache, url) {
  const version = new URL(url, self.location.origin).searchParams.get("v");
  const other = version && (await cache.match(url, { ...MATCH, ignoreSearch: true }));
  if (!other) {
    return false;
  }
  const digest = await crypto.subtle.digest("SHA-256", await other.clone().arrayBuffer());
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0"));
  if (!hex.join("").startsWith(version)) {
    return false;
  }
  await cache.put(url, other);
  return true;
}

/**
 * The page calls this when every file it runs on is saved; with `keepOld` while its sounds are
 * still to come, so that older copies of them can fill in. `scripts` identifies its build:
 * script names carry a content hash, so a page whose scripts are all among them is the
 * same build. An older tab therefore can't adopt a newer page, or drop its files.
 *
 * @param {{ scripts: string[], app: string[], sounds: string[], keepOld?: boolean }} message
 */
async function adopt({ scripts, app, sounds, keepOld = false }) {
  const cache = await caches.open(CACHE_NAME);
  const isThisBuild = async (key) => {
    const page = await cache.match(key, MATCH);
    return Boolean(page) && isBuild(page, scripts);
  };

  if (!(await isThisBuild(NEXT_PAGE)) && !(await isThisBuild(PAGE))) {
    // This page didn't come through the service worker (a forced reload): get a copy.
    const response = await fetch(PAGE, { cache: "no-cache" });
    if (response.status === 200) {
      await cache.put(NEXT_PAGE, response);
    }
  }
  if (await isThisBuild(NEXT_PAGE)) {
    await cache.put(PAGE, await cache.match(NEXT_PAGE, MATCH));
    await cache.delete(NEXT_PAGE);
  }
  if (!(await isThisBuild(PAGE))) {
    return { current: false };
  }
  if (!(await cache.match(NEXT_PAGE, MATCH))) {
    // Nothing newer around: whatever this build doesn't use belongs to an older one.
    const used = new Set([...scripts, ...app, ...sounds]);
    for (const request of await cache.keys()) {
      const { pathname, search } = new URL(request.url);
      const versioned = VERSIONED.some((prefix) => pathname.startsWith(prefix));
      const kept = keepOld && pathname.startsWith("/sounds/");
      if (versioned && !kept && !used.has(pathname + search)) {
        await cache.delete(request, MATCH);
      }
    }
  }
  return { current: true };
}

/** Whether every script the page asks for is one of `scripts`. */
async function isBuild(page, scripts) {
  const html = await page.text();
  const wanted = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((match) =>
    match[1].replaceAll("&amp;", "&"),
  );
  return wanted.length > 0 && wanted.every((script) => scripts.includes(script));
}
