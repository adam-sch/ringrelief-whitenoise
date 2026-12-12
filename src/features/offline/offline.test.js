import { describe, expect, it, vi } from "vitest";
import { SOUNDS } from "@/data/sounds";
import { SOUND_URLS, loadedAppFiles, offlineLabel, startOffline } from "./offline";

const ORIGIN = "https://mixer.test";

function fakePerformance(names) {
  return { getEntriesByType: () => names.map((name) => ({ name })) };
}

function fakeServiceWorker() {
  const listeners = new Set();
  const worker = { postMessage: vi.fn() };
  return {
    worker,
    register: vi.fn(() => Promise.resolve({})),
    ready: Promise.resolve({ active: worker }),
    startMessages: vi.fn(),
    addEventListener: (type, listener) => listeners.add(listener),
    removeEventListener: (type, listener) => listeners.delete(listener),
    emit: (data) => listeners.forEach((listener) => listener({ data })),
  };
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

describe("startOffline", () => {
  it("registers the worker and asks it to save the app and every sound", async () => {
    const serviceWorker = fakeServiceWorker();
    startOffline({
      serviceWorker,
      performance: fakePerformance([`${ORIGIN}/_next/static/chunks/main.js`]),
      origin: ORIGIN,
      onProgress: () => {},
    });
    await vi.waitFor(() => expect(serviceWorker.worker.postMessage).toHaveBeenCalledTimes(2));

    expect(serviceWorker.register).toHaveBeenCalledWith("/sw.js");
    expect(serviceWorker.startMessages).toHaveBeenCalled();
    const [app, sounds] = serviceWorker.worker.postMessage.mock.calls.map(([message]) => message);
    expect(app).toMatchObject({ type: "cache", group: "app" });
    expect(app.urls).toEqual(
      expect.arrayContaining(["/", "/worklets/noise-processor.js", "/_next/static/chunks/main.js"]),
    );
    expect(sounds).toEqual({ type: "cache", group: "sounds", urls: [...SOUND_URLS] });
  });

  it("reports progress of the sounds until stopped", () => {
    const serviceWorker = fakeServiceWorker();
    const onProgress = vi.fn();
    const stop = startOffline({
      serviceWorker,
      performance: fakePerformance([]),
      origin: ORIGIN,
      onProgress,
    });

    serviceWorker.emit({ type: "cache-progress", group: "app", saved: 1, failed: 0, total: 9 });
    serviceWorker.emit({ type: "cache-progress", group: "sounds", saved: 2, failed: 0, total: 5 });
    stop();
    serviceWorker.emit({ type: "cache-progress", group: "sounds", saved: 3, failed: 0, total: 5 });

    expect(onProgress.mock.calls).toEqual([[{ saved: 2, failed: 0, total: 5 }]]);
  });

  it("asks for persistent storage", () => {
    const storage = { persist: vi.fn(() => Promise.resolve(true)) };
    startOffline({
      serviceWorker: fakeServiceWorker(),
      performance: fakePerformance([]),
      origin: ORIGIN,
      onProgress: () => {},
      storage,
    });
    expect(storage.persist).toHaveBeenCalled();
  });
});

describe("offlineLabel", () => {
  it("counts up while saving", () => {
    expect(offlineLabel({ saved: 12, failed: 0, total: 43 })).toBe("Saving for offline: 12 of 43");
  });

  it("says when everything is saved", () => {
    expect(offlineLabel({ saved: 43, failed: 0, total: 43 })).toBe("Works offline");
  });

  it("says how many were saved when some failed", () => {
    expect(offlineLabel({ saved: 40, failed: 3, total: 43 })).toBe("Offline: 40 of 43 saved");
  });
});
