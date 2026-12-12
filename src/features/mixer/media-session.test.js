import { describe, expect, it, vi } from "vitest";
import { mediaTitle, syncMediaSession } from "./media-session";

const fakeSession = () => ({ metadata: null, playbackState: "none", setActionHandler: vi.fn() });

describe("mediaTitle", () => {
  it("names up to three sounds, then counts the rest", () => {
    expect(mediaTitle([])).toBe("ringrelief");
    expect(mediaTitle(["Pink noise", "Rain"])).toBe("Pink noise · Rain");
    expect(mediaTitle(["A", "B", "C", "D", "E"])).toBe("A · B · C +2 more");
  });
});

describe("syncMediaSession", () => {
  it("sets the playback state and wires play, pause, and stop", () => {
    const session = fakeSession();
    const onPlay = vi.fn();
    const onPause = vi.fn();

    syncMediaSession({ playing: true, labels: ["Rain"], onPlay, onPause }, session);

    expect(session.playbackState).toBe("playing");
    const handlers = Object.fromEntries(session.setActionHandler.mock.calls);
    handlers.play();
    handlers.stop();
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(onPause).toHaveBeenCalledTimes(1);
  });

  it("offers next / previous only when given, and names the mix", () => {
    globalThis.MediaMetadata = class {
      constructor(data) {
        Object.assign(this, data);
      }
    };
    try {
      const session = fakeSession();
      const onNext = vi.fn();
      syncMediaSession(
        { playing: true, labels: [], onPlay() {}, onPause() {}, mixName: "Night", onNext },
        session,
      );

      const handlers = Object.fromEntries(session.setActionHandler.mock.calls);
      handlers.nexttrack();
      expect(onNext).toHaveBeenCalled();
      expect(handlers.previoustrack).toBeNull();
      expect(session.metadata.album).toBe("Night");
    } finally {
      delete globalThis.MediaMetadata;
    }
  });

  it("removes its handlers on cleanup", () => {
    const session = fakeSession();
    const cleanup = syncMediaSession(
      { playing: false, labels: [], onPlay: () => {}, onPause: () => {} },
      session,
    );

    cleanup();

    expect(session.setActionHandler).toHaveBeenCalledWith("play", null);
    expect(session.setActionHandler).toHaveBeenCalledWith("pause", null);
  });

  it("skips actions the browser doesn't support", () => {
    const session = fakeSession();
    session.setActionHandler.mockImplementation((action) => {
      if (action === "stop") throw new TypeError("unsupported");
    });

    expect(() =>
      syncMediaSession(
        { playing: false, labels: [], onPlay: () => {}, onPause: () => {} },
        session,
      ),
    ).not.toThrow();
  });
});
