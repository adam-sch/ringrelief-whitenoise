import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SOUNDS } from "@/data/sounds";
import { NOISE_WORKLET_URL } from "@/lib/audio/constants";
import { SOUND_URLS, loadedAppFiles, offlineLabel, pageScripts, startOffline } from "./offline";

const ORIGIN = "https://mixer.test";
const MAIN = "/_next/static/chunks/main.js";
const LAZY = "/_next/static/chunks/mixer.js";

function fakePerformance(names) {
  return { getEntriesByType: () => names.map((name) => ({ name })) };
}

/** A window whose document names one script; loading the app adds another resource. */
function fakeWindow() {
  const resources = [ORIGIN + MAIN];
  return Object.assign(new EventTarget(), {
    resources,
    performance: { getEntriesByType: () => resources.map((name) => ({ name })) },
    document: Object.assign(new EventTarget(), {
      scripts: [{ src: ORIGIN + MAIN }, { src: "" }],
      visibilityState: "visible",
    }),
  });
}

/** A service worker that knows the protocol of public/sw.js. `broken` files never save. */
function fakeServiceWorker() {
  const saved = new Set();
  const broken = new Set();
  const messages = [];
  const container = Object.assign(new EventTarget(), {
    saved,
    broken,
    messages,
    answers: true,
    current: true,
    register: vi.fn(async () => ({})),
    getRegistration: vi.fn(async () => undefined),
  });
  const worker = {
    postMessage(message, [port]) {
      messages.push(message);
      if (!container.answers) return;
      const { type, urls } = message;
      if (type === "missing") {
        port.postMessage({ missing: urls.filter((url) => !saved.has(url)) });
      } else if (type === "save") {
        urls.filter((url) => !broken.has(url)).forEach((url) => saved.add(url));
        port.postMessage({ failed: urls.filter((url) => broken.has(url)) });
      } else {
        port.postMessage({ current: container.current });
      }
    },
  };
  container.ready = Promise.resolve({ active: worker });
  return container;
}

describe("SOUND_URLS", () => {
  it("lists every recording", () => {
    const recordings = SOUNDS.filter((sound) => sound.kind === "recording");
    expect(SOUND_URLS).toHaveLength(recordings.length);
    expect(SOUND_URLS.every((url) => url.startsWith("/sounds/"))).toBe(true);
  });
});

describe("loadedAppFiles", () => {
  it("keeps same-origin build output only", () => {
    const performance = fakePerformance([
      `${ORIGIN}/_next/static/chunks/main.js`,
      `${ORIGIN}/_next/static/media/font.woff2?v=1`,
      `${ORIGIN}/sounds/rain.ogg`,
      "https://elsewhere.test/_next/static/chunks/main.js",
    ]);
    expect(loadedAppFiles(performance, ORIGIN)).toEqual([
      "/_next/static/chunks/main.js",
      "/_next/static/media/font.woff2?v=1",
    ]);
  });
});

describe("pageScripts", () => {
  it("lists the build's scripts and skips inline ones", () => {
    const document = { scripts: [{ src: ORIGIN + MAIN }, { src: "" }] };
    expect(pageScripts(document, ORIGIN)).toEqual([MAIN]);
  });
});

describe("startOffline", () => {
  let window;
  let serviceWorker;
  let onProgress;
  let stop;

  beforeEach(() => {
    window = fakeWindow();
    serviceWorker = fakeServiceWorker();
    onProgress = vi.fn();
  });

  afterEach(() => stop?.());

  function start(options = {}) {
    stop = startOffline({
      serviceWorker,
      window,
      origin: ORIGIN,
      loadApp: async () => window.resources.push(ORIGIN + LAZY),
      onProgress,
      ...options,
    });
  }

  const lastProgress = () => onProgress.mock.lastCall?.[0];
  const waitForStatus = (status) =>
    vi.waitFor(() => expect(lastProgress()?.status).toBe(status), { timeout: 5000 });

  it("saves the app, the parts that load later, and every sound, then adopts the page", async () => {
    start();
    await waitForStatus("ready");

    for (const url of [MAIN, LAZY, NOISE_WORKLET_URL, "/icon.svg", ...SOUND_URLS]) {
      expect(serviceWorker.saved).toContain(url);
    }
    const adopt = serviceWorker.messages.at(-1);
    expect(adopt).toMatchObject({ type: "adopt", scripts: [MAIN], sounds: [...SOUND_URLS] });
    expect(adopt.app).toEqual(expect.arrayContaining([MAIN, LAZY, NOISE_WORKLET_URL]));
    expect(lastProgress().saved).toBe(lastProgress().total);
  });

  it("counts up while saving, and never says ready before everything is saved", async () => {
    start();
    await waitForStatus("ready");
    const steps = onProgress.mock.calls.map(([progress]) => progress);
    expect(steps[0]).toMatchObject({ status: "saving", saved: 0 });
    expect(steps.slice(0, -1).every(({ status }) => status === "saving")).toBe(true);
  });

  it("goes straight to ready when nothing is missing", async () => {
    start();
    await waitForStatus("ready");
    stop();
    onProgress.mockClear();
    start();
    await waitForStatus("ready");
    expect(onProgress).toHaveBeenCalledTimes(1);
  });

  it("isn't ready while a file is missing, and tries again when the connection returns", async () => {
    serviceWorker.broken.add(SOUND_URLS[0]);
    start();
    await waitForStatus("incomplete");
    expect(lastProgress().saved).toBe(lastProgress().total - 1);
    expect(serviceWorker.messages.some(({ type }) => type === "adopt")).toBe(false);

    serviceWorker.broken.clear();
    // The run that reported "incomplete" may still be finishing.
    await vi.waitFor(() => {
      window.dispatchEvent(new Event("online"));
      expect(lastProgress().status).toBe("ready");
    });
  });

  it("leaves the sounds for later on a metered connection, but saves the app", async () => {
    const connection = Object.assign(new EventTarget(), { type: "cellular", saveData: false });
    start({ connection });
    await waitForStatus("waiting");
    expect(serviceWorker.saved).toContain(MAIN);
    expect(serviceWorker.saved).toContain(NOISE_WORKLET_URL);
    expect(SOUND_URLS.filter((url) => serviceWorker.saved.has(url))).toEqual([]);

    const adopts = () => serviceWorker.messages.filter(({ type }) => type === "adopt");
    await vi.waitFor(() => expect(adopts()).toHaveLength(1));
    expect(adopts()[0].keepOld).toBe(true);

    connection.type = "wifi";
    await vi.waitFor(() => {
      connection.dispatchEvent(new Event("change"));
      expect(lastProgress().status).toBe("ready");
    });
    expect(SOUND_URLS.filter((url) => !serviceWorker.saved.has(url))).toEqual([]);
  });

  it("doesn't keep the page on a metered connection when a file of the app is missing", async () => {
    serviceWorker.broken.add(MAIN);
    start({ connection: { type: "cellular" } });
    await waitForStatus("waiting");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(serviceWorker.messages.map(({ type }) => type)).not.toContain("adopt");
  });

  it("stops in the middle when the connection becomes metered", async () => {
    const connection = Object.assign(new EventTarget(), { type: "wifi", saveData: false });
    onProgress.mockImplementation(({ saved }) => {
      if (saved > 20) connection.saveData = true;
    });
    start({ connection });
    await waitForStatus("waiting");
    expect(lastProgress().saved).toBeLessThan(40);
  });

  it("tries again when a new service worker takes over from one that doesn't answer", async () => {
    vi.useFakeTimers();
    try {
      serviceWorker.answers = false;
      start();
      await vi.advanceTimersByTimeAsync(100);
      expect(serviceWorker.messages.map(({ type }) => type)).toEqual(["missing"]);

      serviceWorker.answers = true;
      serviceWorker.dispatchEvent(new Event("controllerchange"));
      await vi.advanceTimersByTimeAsync(10_000);
    } finally {
      vi.useRealTimers();
    }
    await waitForStatus("ready");
  });

  it("doesn't claim to work offline when another build is the one saved", async () => {
    serviceWorker.current = false;
    start();
    await vi.waitFor(() => expect(serviceWorker.messages.at(-1)?.type).toBe("adopt"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(lastProgress().status).toBe("saving");
  });

  it("uses the installed worker when registering fails", async () => {
    serviceWorker.register.mockRejectedValue(new TypeError("offline"));
    serviceWorker.getRegistration.mockResolvedValue({});
    start();
    await waitForStatus("ready");
  });

  it("stops reporting when stopped", async () => {
    start();
    await vi.waitFor(() => expect(onProgress).toHaveBeenCalled());
    stop();
    onProgress.mockClear();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(onProgress).not.toHaveBeenCalled();
  });

  it("asks for persistent storage", () => {
    const storage = { persist: vi.fn(() => Promise.resolve(true)) };
    start({ storage });
    expect(storage.persist).toHaveBeenCalled();
  });
});

describe("offlineLabel", () => {
  it.each([
    ["saving", "Saving for offline: 12 of 43"],
    ["incomplete", "Offline: 12 of 43 saved"],
    ["waiting", "Offline once on Wi-Fi"],
    ["ready", "Works offline"],
  ])("%s", (status, label) => {
    expect(offlineLabel({ status, saved: 12, total: 43 })).toBe(label);
  });
});
