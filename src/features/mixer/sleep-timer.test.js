import { beforeEach, describe, expect, it } from "vitest";
import {
  held,
  HELD_FOR_MS,
  loadSleepTimer,
  running,
  storeSleepTimer,
  timeLeft,
} from "./sleep-timer";

const MINUTE = 60_000;
const NOW = 1_800_000_000_000;

describe("sleep timer", () => {
  beforeEach(() => localStorage.clear());

  it("keeps the time that is left over a pause", () => {
    const paused = held({ endsAt: NOW + 10 * MINUTE }, NOW);
    expect(timeLeft(paused, NOW + 5 * MINUTE)).toBe(10 * MINUTE);
    expect(running(paused, NOW + 5 * MINUTE)).toEqual({ endsAt: NOW + 15 * MINUTE });
  });

  it("is off when it has run out, whoever asks", () => {
    expect(held({ endsAt: NOW }, NOW)).toBeNull();
    expect(running({ endsAt: NOW - 1 }, NOW)).toBeNull();
    expect(running(null, NOW)).toBeNull();
    expect(held(null, NOW)).toBeNull();
  });

  it("forgets one that was held so long that it belongs to another night", () => {
    const paused = { left: 20 * MINUTE, heldAt: NOW };
    expect(running(paused, NOW + HELD_FOR_MS - 1)).not.toBeNull();
    expect(running(paused, NOW + HELD_FOR_MS)).toBeNull();
    storeSleepTimer(paused);
    expect(loadSleepTimer(undefined, NOW + HELD_FOR_MS)).toBeNull();
  });

  it("comes back held after a reload, whether it ran or not", () => {
    storeSleepTimer({ endsAt: NOW + 10 * MINUTE });
    expect(loadSleepTimer(undefined, NOW)).toEqual({ left: 10 * MINUTE, heldAt: NOW });
    expect(loadSleepTimer(undefined, NOW + 11 * MINUTE)).toBeNull();

    storeSleepTimer({ left: 5 * MINUTE, heldAt: NOW });
    expect(loadSleepTimer(undefined, NOW + MINUTE)).toEqual({ left: 5 * MINUTE, heldAt: NOW });
    storeSleepTimer(null);
    expect(loadSleepTimer(undefined, NOW)).toBeNull();
    expect(Object.keys(localStorage)).toEqual(["ringrelief:sleep-timer:v1"]); // nothing set aside
  });

  it.each(["7", '"x"', "{}", '{"left":-1,"heldAt":1}', '{"left":60000}', '{"endsAt":"soon"}', "{"])(
    "is off when what is stored is no timer: %s",
    (text) => {
      localStorage.setItem("ringrelief:sleep-timer:v1", text);
      expect(loadSleepTimer(undefined, NOW)).toBeNull();
    },
  );
});
