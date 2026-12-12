/** How many sound names the lock screen shows before "+N more". */
const MAX_NAMED = 3;

/**
 * The lock-screen title for the sounds that are on.
 *
 * @param {readonly string[]} labels
 */
export function mediaTitle(labels) {
  if (labels.length === 0) {
    return "ringrelief";
  }
  const named = labels.slice(0, MAX_NAMED).join(" · ");
  const rest = labels.length - MAX_NAMED;
  return rest > 0 ? `${named} +${rest} more` : named;
}

/**
 * Tells the OS what's playing and what its media buttons (lock screen, notification,
 * headset, keyboard media keys) should do.
 *
 * The OS only shows these controls while a media element is playing; the engine plays
 * through one for that reason (`src/lib/audio/media-output.js`).
 *
 * @param {object} options
 * @param {boolean} options.playing
 * @param {readonly string[]} options.labels labels of the sounds that are on
 * @param {() => void} options.onPlay
 * @param {() => void} options.onPause
 * @param {string} [options.mixName] the saved mix playing, if any; shown as the album
 * @param {() => void} [options.onNext] next saved mix; the button shows only when given
 * @param {() => void} [options.onPrevious] previous saved mix
 * @param {MediaSession | undefined} [session] injectable for tests
 * @returns {() => void} removes the handlers
 */
export function syncMediaSession(
  { playing, labels, onPlay, onPause, mixName, onNext, onPrevious },
  session = globalThis.navigator?.mediaSession,
) {
  if (!session) {
    return () => {};
  }
  if (typeof MediaMetadata === "function") {
    session.metadata = new MediaMetadata({
      title: mediaTitle(labels),
      artist: "ringrelief",
      ...(mixName && { album: mixName }),
    });
  }
  session.playbackState = playing ? "playing" : "paused";

  const handlers = {
    play: onPlay,
    pause: onPause,
    stop: onPause,
    nexttrack: onNext ?? null,
    previoustrack: onPrevious ?? null,
  };
  for (const [action, handler] of Object.entries(handlers)) {
    setHandler(session, action, handler);
  }
  return () => {
    for (const action of Object.keys(handlers)) {
      setHandler(session, action, null);
    }
  };
}

/** Browsers throw for actions they don't support; skip those. */
function setHandler(session, action, handler) {
  try {
    session.setActionHandler(action, handler);
  } catch {
    // Unsupported action.
  }
}
