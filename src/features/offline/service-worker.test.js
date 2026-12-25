// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Runs the real service worker file (public/sw.js) against stand-ins for its globals. */
const source = readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8");
const ORIGIN = "https://mixer.test";

const pageFor = (build) =>
  `<html><script src="/_next/static/${build}.js" async=""></script><p>${build}</p></html>`;
const scriptOf = (build) => `/_next/static/${build}.js`;
const hashOf = (content) => createHash("sha256").update(content).digest("hex").slice(0, 10);

/** Cache Storage's Cache, for same-origin GETs: a map from path and query to response. */
class FakeCache {
  files = new Map();
  full = false;

  key(request) {
    const url = new URL(typeof request === "string" ? request : request.url, ORIGIN);
    return url.pathname + url.search;
  }

  async match(request, { ignoreSearch = false } = {}) {
    const wanted = this.key(request);
    const path = (key) => key.split("?")[0];
    for (const [key, response] of this.files) {
      if (key === wanted || (ignoreSearch && path(key) === path(wanted))) {
        return response.clone();
      }
    }
    return undefined;
  }

  async put(request, response) {
    if (this.full) throw new DOMException("Full", "QuotaExceededError");
    this.files.set(this.key(request), response.clone());
  }

  async delete(request) {
    return this.files.delete(this.key(request));
  }

  async keys() {
    return [...this.files.keys()].map((key) => ({ url: ORIGIN + key }));
  }
}

/** @type {FakeCache} */
let cache;
/** What the server has: path → content, status, or a function returning a response. */
let server;
let listeners;
let pending;

const serverFetch = vi.fn(async (request) => {
  const key = cache.key(request);
  const answer = server[key] ?? server[key.split("?")[0]];
  if (answer === undefined) return new Response("Not found", { status: 404 });
  if (typeof answer === "function") return answer();
  if (typeof answer === "number") return new Response("", { status: answer });
  return new Response(answer);
});

/** Starts a fresh worker over the same cache, like a browser restart. */
function startWorker() {
  listeners = {};
  const self = {
    location: { origin: ORIGIN },
    clients: { claim: async () => {} },
    skipWaiting: () => {},
    addEventListener: (type, listener) => (listeners[type] = listener),
  };
  new Function("self", "caches", "fetch", source)(self, { open: async () => cache }, serverFetch);
}

/** Everything the worker was asked to keep running for. */
const settle = async () => {
  while (pending.length > 0) await pending.shift();
};
const waitUntil = (promise) => pending.push(promise);

async function install() {
  listeners.install({ waitUntil });
  await settle();
}

/** @returns {Promise<Response> | null} null when the worker leaves the request alone */
function request(path, { mode = "no-cors", method = "GET", headers = {} } = {}) {
  let answer = null;
  listeners.fetch({
    request: { url: ORIGIN + path, mode, method, headers: new Headers(headers) },
    respondWith: (response) => (answer = Promise.resolve(response)),
    waitUntil,
  });
  return answer;
}

async function openPage() {
  const response = await request("/", { mode: "navigate" });
  await settle();
  return response.text();
}

async function ask(message) {
  const port = { postMessage: vi.fn() };
  listeners.message({ data: message, ports: [port], waitUntil });
  await settle();
  return port.postMessage.mock.calls[0]?.[0];
}

const SOUND = "/sounds/rain.ogg";

/** What a page of this build does once it runs: save its files, then adopt itself. */
async function runBuild(build, { sounds = [SOUND] } = {}) {
  const scripts = [scriptOf(build)];
  const { failed } = await ask({ type: "save", urls: [...scripts, ...sounds] });
  if (failed.length > 0) return { failed };
  return ask({ type: "adopt", scripts, app: scripts, sounds });
}

function deploy(build) {
  server["/"] = pageFor(build);
  server[scriptOf(build)] = `script ${build}`;
}

const goOffline = () => {
  serverFetch.mockImplementation(async () => {
    throw new TypeError("Failed to fetch");
  });
};

const originalFetch = serverFetch.getMockImplementation();

beforeEach(async () => {
  serverFetch.mockReset().mockImplementation(originalFetch);
  cache = new FakeCache();
  server = { [SOUND]: "rain" };
  pending = [];
  deploy("one");
  startWorker();
  await install();
});

describe("service worker", () => {
  it("opens the app and its sounds offline after the first visit", async () => {
    expect(await runBuild("one")).toEqual({ current: true });
    goOffline();
    startWorker();

    expect(await openPage()).toBe(pageFor("one"));
    expect(await (await request(scriptOf("one"))).text()).toBe("script one");
    expect(await (await request(SOUND)).text()).toBe("rain");
  });

  it("says which files aren't saved yet", async () => {
    await ask({ type: "save", urls: [SOUND] });
    expect(await ask({ type: "missing", urls: [SOUND, "/sounds/new.ogg"] })).toEqual({
      missing: ["/sounds/new.ogg"],
    });
  });

  it("shows a deploy at once, but keeps the old build for offline until the new one is saved", async () => {
    await runBuild("one");
    deploy("two");
    expect(await openPage()).toBe(pageFor("two"));

    goOffline();
    expect(await openPage()).toBe(pageFor("one"));

    serverFetch.mockImplementation(originalFetch);
    expect(await runBuild("two")).toEqual({ current: true });
    goOffline();
    expect(await openPage()).toBe(pageFor("two"));
  });

  it("drops files of the old build and sounds that were removed, once the new one is adopted", async () => {
    await runBuild("one", { sounds: [SOUND] });
    deploy("two");
    server["/sounds/waves.ogg"] = "waves";
    await openPage();
    await runBuild("two", { sounds: ["/sounds/waves.ogg"] });
    expect([...cache.files.keys()].sort()).toEqual(["/", scriptOf("two"), "/sounds/waves.ogg"]);
  });

  it("opens a new build offline with the old sounds while the new ones are still to come", async () => {
    const [old, next] = [`${SOUND}?v=1`, `${SOUND}?v=2`];
    server[old] = "old rain";
    await runBuild("one", { sounds: [old] });
    deploy("two");
    await openPage();
    const scripts = [scriptOf("two")];
    await ask({ type: "save", urls: scripts });
    const adopt = { type: "adopt", scripts, app: scripts, sounds: [next], keepOld: true };
    expect(await ask(adopt)).toEqual({ current: true });
    expect(cache.files.has(scriptOf("one"))).toBe(false);

    goOffline();
    expect(await openPage()).toBe(pageFor("two"));
    expect(await (await request(next)).text()).toBe("old rain");
  });

  it("doesn't let an older tab adopt a newer page or drop its files", async () => {
    await runBuild("one");
    deploy("two");
    await openPage();
    await ask({ type: "save", urls: [scriptOf("two")] });

    expect(await runBuild("one")).toEqual({ current: true }); // still what opens offline
    expect(cache.files.has(scriptOf("two"))).toBe(true);

    await runBuild("two");
    expect(await runBuild("one")).toEqual({ current: false });
    expect(cache.files.has(scriptOf("two"))).toBe(true);
  });

  it("fetches the page when it was opened around the service worker", async () => {
    cache.files.clear();
    expect(await runBuild("one")).toEqual({ current: true });
    expect(cache.files.has("/")).toBe(true);
  });

  it.each([500, 502, 404])("opens the saved page when the server answers %i", async (status) => {
    await runBuild("one");
    server["/"] = status;
    expect(await openPage()).toBe(pageFor("one"));
  });

  it("opens the saved page when the server is slow, and still keeps the late one", async () => {
    vi.useFakeTimers();
    try {
      await runBuild("one");
      deploy("two");
      let arrive;
      server["/"] = () => new Promise((resolve) => (arrive = resolve));
      const opening = request("/", { mode: "navigate" });
      await vi.advanceTimersByTimeAsync(4000);
      expect(await (await opening).text()).toBe(pageFor("one"));

      arrive(new Response(pageFor("two")));
      await settle();
      expect(await runBuild("two")).toEqual({ current: true });
    } finally {
      vi.useRealTimers();
    }
  });

  it("still answers when the disk is full", async () => {
    cache.full = true;
    expect(await openPage()).toBe(pageFor("one"));
    expect(await (await request(SOUND)).text()).toBe("rain");
    await settle();
    expect(await ask({ type: "save", urls: [SOUND] })).toEqual({ failed: [SOUND] });
  });

  it("downloads a replaced sound, but not one that only got a new address", async () => {
    await cache.put(SOUND, new Response("rain"));
    serverFetch.mockClear();

    const same = `${SOUND}?v=${hashOf("rain")}`;
    expect(await ask({ type: "save", urls: [same] })).toEqual({ failed: [] });
    expect(serverFetch).not.toHaveBeenCalled();

    server[SOUND] = "better rain";
    const replaced = `${SOUND}?v=${hashOf("better rain")}`;
    await ask({ type: "save", urls: [replaced] });
    expect(await (await request(replaced)).text()).toBe("better rain");
  });

  it("plays another version of a sound offline when the wanted one isn't saved", async () => {
    await cache.put(`${SOUND}?v=old`, new Response("rain"));
    goOffline();
    expect(await (await request(`${SOUND}?v=new`)).text()).toBe("rain");
  });

  it("downloads a file once when two tabs ask for it together", async () => {
    serverFetch.mockClear();
    await Promise.all([ask({ type: "save", urls: [SOUND] }), ask({ type: "save", urls: [SOUND] })]);
    expect(serverFetch).toHaveBeenCalledTimes(1);
  });

  it("recognizes its build when script addresses have several parameters", async () => {
    server["/"] = '<html><script src="/_next/static/one.js?a=1&amp;b=2"></script></html>';
    await openPage();
    const scripts = ["/_next/static/one.js?a=1&b=2"];
    expect(await ask({ type: "adopt", scripts, app: scripts, sounds: [] })).toEqual({
      current: true,
    });
  });

  it("falls back to the saved icon when the server fails", async () => {
    server["/icon.svg"] = "moon";
    await request("/icon.svg?abc");
    await settle();
    server["/icon.svg"] = 502;
    expect(await (await request("/icon.svg")).text()).toBe("moon");
  });

  it("leaves other requests alone", () => {
    expect(request(SOUND, { method: "POST" })).toBeNull();
    expect(request(SOUND, { headers: { range: "bytes=0-" } })).toBeNull();
    expect(request("/other", { mode: "navigate" })).toBeNull();
    expect(request("/?_rsc=abc")).toBeNull();
  });

  it("ignores messages it doesn't know, or that can't be answered", async () => {
    expect(await ask({ type: "cache", urls: [SOUND] })).toBeUndefined();
    expect(() => listeners.message({ data: { type: "save" }, ports: [], waitUntil })).not.toThrow();
  });
});
