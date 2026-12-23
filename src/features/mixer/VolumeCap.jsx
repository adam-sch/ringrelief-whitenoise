import { roundToStep } from "./slider-drag";
import { describePercent } from "./VolumeSlider";

/** @param {number} volume 0–1 */
const inPercent = (volume) => describePercent(roundToStep(volume * 100, 0.1));

/**
 * Sets the current master volume as the most the slider allows, or removes that limit.
 *
 * @param {object} props
 * @param {number | null} props.cap 0–1, or null when there is none
 * @param {number} props.volume the master volume now, 0–1
 * @param {() => void} props.onSet
 * @param {() => void} props.onRemove
 */
export function VolumeCap({ cap, volume, onSet, onRemove }) {
  if (cap === null) {
    return (
      <button
        type="button"
        onClick={onSet}
        disabled={volume === 0}
        className="min-h-11 self-start rounded-md border px-3 text-sm disabled:opacity-40"
      >
        Set {inPercent(volume)} as maximum volume
      </button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="text-sm tabular-nums">Maximum volume: {inPercent(cap)}</p>
      <button type="button" onClick={onRemove} className="min-h-11 rounded-md border px-3 text-sm">
        Remove maximum
      </button>
    </div>
  );
}
