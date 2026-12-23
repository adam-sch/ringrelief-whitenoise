import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAudioBuffer, FakeAudioContext } from "../testing/fake-audio-context";
import { createBufferCache, createRecordingSource } from "./recording";

/** Lets pending promise callbacks run. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("createRecordingSource", () => {
  it("is silent until the buffer arrives, then loops it from a random point and fades in", async () => {
    const context = new FakeAudioContext();
    createRecordingSource(context, Promise.resolve(new FakeAudioBuffer(80)), {
      random: () => 0.25,
    });
    // The first gain created is the fade at the head of the chain.
    const [fade] = context.gains;
    expect(fade.gain.value).toBe(0);

    await flush();

    const [player] = context.bufferSources;
    expect(player.loop).toBe(true);
    expect(player.loopEnd).toBe(80);
    expect(player.isConnectedTo(fade)).toBe(true);
    expect(player.start).toHaveBeenCalledWith(0, 20);
    expect(fade.gain.value).toBe(1);
  });

  it("fades in to the recording's own trim", async () => {
    const context = new FakeAudioContext();
    createRecordingSource(context, Promise.resolve(new FakeAudioBuffer(80)), { gainDb: -6 });

    await flush();

    expect(context.gains[0].gain.value).toBeCloseTo(0.501, 3);
  });

  it("never boosts a recording", async () => {
    const context = new FakeAudioContext();
    createRecordingSource(context, Promise.resolve(new FakeAudioBuffer(80)), { gainDb: 6 });

    await flush();

    expect(context.gains[0].gain.value).toBe(1);
  });

  it("never starts if stopped before the buffer arrives", async () => {
    const context = new FakeAudioContext();
    const source = createRecordingSource(context, Promise.resolve(new FakeAudioBuffer(60)));

    source.stop();
    await flush();

    expect(context.bufferSources).toHaveLength(0);
  });

  it("stops and disconnects the player", async () => {
    const context = new FakeAudioContext();
    const source = createRecordingSource(context, Promise.resolve(new FakeAudioBuffer(60)));
    await flush();

    source.stop();

    const [player] = context.bufferSources;
    expect(player.stop).toHaveBeenCalled();
    expect(player.connections.size).toBe(0);
  });

  it("reports a failed load", async () => {
    const onError = vi.fn();
    const error = new Error("404");
    createRecordingSource(new FakeAudioContext(), Promise.reject(error), { onError });

    await flush();

    expect(onError).toHaveBeenCalledWith(error);
  });

  it("doesn't report a failed load after it was stopped", async () => {
    const onError = vi.fn();
    const source = createRecordingSource(new FakeAudioContext(), Promise.reject(new Error("x")), {
      onError,
    });

    source.stop();
    await flush();

    expect(onError).not.toHaveBeenCalled();
  });
});

describe("createBufferCache", () => {
  const RAIN = "/sounds/rain.ogg";
  let context;
  let fetchArrayBuffer;
  let cache;

  beforeEach(() => {
    context = new FakeAudioContext();
    fetchArrayBuffer = vi.fn(async () => new ArrayBuffer(8));
    cache = createBufferCache(context, fetchArrayBuffer);
  });

  /** Loads a URL and releases it again, like a sound turned on and off. */
  async function use(url) {
    const { buffer, release } = cache.acquire(url);
    await buffer;
    release();
  }
  const fetchesOf = (url) => fetchArrayBuffer.mock.calls.filter(([called]) => called === url);

  it("fetches and decodes a file once for all its users", async () => {
    const [a, b] = await Promise.all([cache.acquire(RAIN).buffer, cache.acquire(RAIN).buffer]);

    expect(a).toBe(b);
    expect(fetchArrayBuffer).toHaveBeenCalledTimes(1);
    expect(context.decodeAudioData).toHaveBeenCalledTimes(1);
  });

  it("retries a file whose load failed", async () => {
    fetchArrayBuffer.mockRejectedValueOnce(new Error("offline"));

    await expect(cache.acquire(RAIN).buffer).rejects.toThrow("offline");
    await expect(cache.acquire(RAIN).buffer).resolves.toBeInstanceOf(FakeAudioBuffer);
    expect(fetchArrayBuffer).toHaveBeenCalledTimes(2);
  });

  it("keeps the two files released last and forgets older ones", async () => {
    await use("/a");
    await use("/b");
    await use("/c");

    await use("/b");
    await use("/c");
    expect(fetchArrayBuffer).toHaveBeenCalledTimes(3);

    await use("/a");
    expect(fetchesOf("/a")).toHaveLength(2);
  });

  it("never forgets a file that is still in use", async () => {
    const first = cache.acquire(RAIN);
    const second = cache.acquire(RAIN);
    first.release();
    first.release(); // a second call must not count as the other user's release
    for (const url of ["/a", "/b", "/c"]) await use(url);

    expect(cache.acquire(RAIN).buffer).toBe(second.buffer);
    expect(fetchesOf(RAIN)).toHaveLength(1);
  });

  it("shares a load that is released and wanted again before it finishes", async () => {
    const first = cache.acquire(RAIN);
    first.release();
    const second = cache.acquire(RAIN);

    await expect(second.buffer).resolves.toBeInstanceOf(FakeAudioBuffer);
    expect(fetchArrayBuffer).toHaveBeenCalledTimes(1);
  });

  it("doesn't decode a file forgotten while it was loading", async () => {
    for (const url of ["/a", "/b", "/c"]) cache.acquire(url).release();
    await flush();

    expect(fetchArrayBuffer).toHaveBeenCalledTimes(3);
    expect(context.decodeAudioData).toHaveBeenCalledTimes(2);
  });

  it("doesn't let an old failed load disturb a newer one for the same file", async () => {
    let failOld;
    fetchArrayBuffer.mockReturnValueOnce(new Promise((_, reject) => (failOld = reject)));
    const old = cache.acquire(RAIN);
    old.buffer.catch(() => {});
    old.release();
    await use("/a");
    await use("/b"); // pushes the old load out
    const newer = cache.acquire(RAIN);

    failOld(new Error("timeout"));
    await flush();

    expect(cache.acquire(RAIN).buffer).toBe(newer.buffer);
  });
});
