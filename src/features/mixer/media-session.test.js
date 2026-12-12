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
