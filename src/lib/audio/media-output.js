/**
 * Plays the engine's output through an `<audio>` element instead of straight to the
 * speakers.
 *
 * Chrome on Android shows lock-screen and notification media controls, and keeps a
 * page's audio going with the screen off, only for a playing media element. Web Audio
 * alone doesn't count. So the final mix goes into a MediaStream, and a hidden element
 * plays that stream. See ADR 0004.
 *
 * @param {AudioContext} context
 * @param {object} [options]
 * @param {() => HTMLAudioElement} [options.createElement] injectable for tests
 * @param {() => void} [options.onExternalPause] called when something other than
 *   `pause()` pauses the element (the OS during a call, the browser's own controls)
 * @returns {{ input: AudioNode, play: () => Promise<void>, pause: () => void, dispose: () => void } | null}
 *   null when the browser can't route Web Audio into a media element
 */
export function createMediaOutput(
  context,
  { createElement = () => new Audio(), onExternalPause } = {},
) {
  if (typeof context.createMediaStreamDestination !== "function") {
    return null;
  }
  const destination = context.createMediaStreamDestination();
  const element = createElement();
  element.srcObject = destination.stream;
  // The pause event arrives asynchronously, so track intent rather than "is pausing".
  let wantPlaying = false;
  const handlePause = () => {
    if (wantPlaying) {
      wantPlaying = false;
      onExternalPause?.();
    }
  };
  element.addEventListener("pause", handlePause);

  return {
    input: destination,
    async play() {
      wantPlaying = true;
      try {
        await element.play();
      } catch (error) {
        wantPlaying = false;
        throw error;
      }
    },
    pause() {
      wantPlaying = false;
      element.pause();
    },
    dispose() {
      wantPlaying = false;
      element.removeEventListener("pause", handlePause);
      element.pause();
      element.srcObject = null;
      destination.disconnect();
    },
  };
}
