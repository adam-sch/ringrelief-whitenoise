import { describe, expect, it } from "vitest";
import { balanceToGains, createBalance } from "./balance";
import { FakeAudioContext } from "./testing/fake-audio-context";

describe("balanceToGains", () => {
  it("is full level on both sides when centred", () => {
    expect(balanceToGains(0)).toEqual({ left: 1, right: 1 });
  });

  it("lowers only the opposite side", () => {
    expect(balanceToGains(0.5)).toEqual({ left: 0.5, right: 1 });
    expect(balanceToGains(-0.25)).toEqual({ left: 1, right: 0.75 });
  });

  it("silences the opposite side at the ends, and clamps beyond them", () => {
    expect(balanceToGains(1)).toEqual({ left: 0, right: 1 });
    expect(balanceToGains(-3)).toEqual({ left: 1, right: 0 });
  });

  it("rejects non-numeric input", () => {
    expect(() => balanceToGains(undefined)).toThrow(RangeError);
  });
});

describe("createBalance", () => {
  it("copies mono input to both sides and keeps stereo channels separate", () => {
    const context = new FakeAudioContext();
    const { input, output } = createBalance(context);
    const [splitter] = context.splitters;
    const [merger] = context.mergers;

    expect(input).toMatchObject({
      channelCount: 2,
      channelCountMode: "explicit",
      channelInterpretation: "speakers",
    });
    expect(input.isConnectedTo(splitter)).toBe(true);
    expect(output).toBe(merger);

    // splitter output 0 → left gain → merger input 0; output 1 → right gain → input 1
    for (const side of [0, 1]) {
      const { destination: sideGain } = splitter.routes.find((route) => route.output === side);
      expect(sideGain.routes).toEqual([{ destination: merger, output: 0, input: side }]);
    }
  });
});
