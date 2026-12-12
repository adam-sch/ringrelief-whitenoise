import { TILT_PIVOT_HZ, TILT_SHELF_DB } from "../constants";
import { clamp, rampParam } from "../params";

/**
 * A tone control: tilts the spectrum darker (more bass, less treble) or brighter, around
 * a pivot near 1 kHz. Two shelving filters move in opposite directions, so at 0 both
 * are flat and the stage is transparent.
 *
 * Graph: input (low shelf) → high shelf → output.
 *
 * @param {BaseAudioContext} context
 * @param {number} [tilt] −1 (darkest) to 1 (brightest)
 */
export function createTiltStage(context, tilt = 0) {
  const low = context.createBiquadFilter();
  low.type = "lowshelf";
  low.frequency.value = TILT_PIVOT_HZ;
  const high = context.createBiquadFilter();
  high.type = "highshelf";
  high.frequency.value = TILT_PIVOT_HZ;
  low.connect(high);
  applyGains(tilt, (param, value) => {
    param.value = value; // not connected to anything yet, so nothing can click
  });

  /**
   * @param {number} value
   * @param {(param: AudioParam, db: number) => void} set
   */
  function applyGains(value, set) {
    const db = clamp(value, -1, 1) * TILT_SHELF_DB;
    set(low.gain, 0 - db); // not -db, which would be -0 when flat
    set(high.gain, db);
  }

  return {
    input: low,
    output: high,
    /** @param {number} value −1 (darkest) to 1 (brightest) */
    setTilt(value) {
      applyGains(value, (param, db) => rampParam(context, param, db));
    },
    disconnect() {
      low.disconnect();
      high.disconnect();
    },
  };
}
