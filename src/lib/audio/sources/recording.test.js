import { describe, expect, it, vi } from "vitest";
import { FakeAudioBuffer, FakeAudioContext } from "../testing/fake-audio-context";
import { createBufferLoader, createRecordingSource } from "./recording";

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
    expect(player.isConnectedTo(fade)).toBe(true);
    expect(player.start).toHaveBeenCalledWith(0, 20);
    expect(fade.gain.value).toBe(1);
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

describe("createBufferLoader", () => {
  it("fetches and decodes each URL once", async () => {
    const context = new FakeAudioContext();
    const fetchArrayBuffer = vi.fn(async () => new ArrayBuffer(8));
    const load = createBufferLoader(context, fetchArrayBuffer);

    const [a, b] = await Promise.all([load("/sounds/rain.ogg"), load("/sounds/rain.ogg")]);

    expect(a).toBe(b);
    expect(fetchArrayBuffer).toHaveBeenCalledTimes(1);
    expect(context.decodeAudioData).toHaveBeenCalledTimes(1);
  });

  it("retries a URL whose load failed", async () => {
    const context = new FakeAudioContext();
    const fetchArrayBuffer = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(new ArrayBuffer(8));
    const load = createBufferLoader(context, fetchArrayBuffer);

    await expect(load("/sounds/rain.ogg")).rejects.toThrow("offline");
    await expect(load("/sounds/rain.ogg")).resolves.toBeInstanceOf(FakeAudioBuffer);
    expect(fetchArrayBuffer).toHaveBeenCalledTimes(2);
  });
});
