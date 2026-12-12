import { describe, expect, it, vi } from "vitest";
import { createMediaOutput } from "./media-output";
import { FakeAudioContext, FakeMediaElement, withMediaStream } from "./testing/fake-audio-context";

describe("createMediaOutput", () => {
  it("is null when the browser can't route into a MediaStream", () => {
    expect(createMediaOutput(new FakeAudioContext())).toBeNull();
  });

  it("plays the context's stream through the element", async () => {
    const context = withMediaStream(new FakeAudioContext());
    const element = new FakeMediaElement();
    const output = createMediaOutput(context, { createElement: () => element });

    await output.play();

    expect(output.input).toBe(context.streamDestinations[0]);
    expect(element.srcObject).toBe(context.streamDestinations[0].stream);
    expect(element.play).toHaveBeenCalled();
  });

  it("reports a pause it didn't ask for, but not its own", async () => {
    const onExternalPause = vi.fn();
    const element = new FakeMediaElement();
    const output = createMediaOutput(withMediaStream(new FakeAudioContext()), {
      createElement: () => element,
      onExternalPause,
    });

    await output.play();
    output.pause();
    await Promise.resolve();
    expect(onExternalPause).not.toHaveBeenCalled();

    await output.play();
    element.simulateExternalPause();
    expect(onExternalPause).toHaveBeenCalledTimes(1);
  });

  it("releases the stream on dispose", async () => {
    const element = new FakeMediaElement();
    const output = createMediaOutput(withMediaStream(new FakeAudioContext()), {
      createElement: () => element,
    });

    output.dispose();

    expect(element.srcObject).toBeNull();
    expect(element.pause).toHaveBeenCalled();
  });
});
