import { useState } from "react";
import { FREQUENCY_RANGE } from "./mixer-state";
import {
  answerPitchSearch,
  currentGuess,
  isPitchSearchDone,
  PITCH_FINDER_STEPS,
  startPitchSearch,
} from "./pitch-finder";

const buttonClass = "min-h-11 rounded-md border px-3 text-sm disabled:opacity-40";

/**
 * A guided "higher or lower?" search that sets the pure tone to the pitch of a ringing.
 *
 * @param {object} props
 * @param {number} props.frequency the tone's current frequency, Hz
 * @param {(hz: number) => void} props.onFrequencyChange
 * @param {boolean} props.playing
 */
export function PitchFinder({ frequency, onFrequencyChange, playing }) {
  const [search, setSearch] = useState(
    /** @type {import("./pitch-finder").PitchSearch | null} */ (null),
  );

  /** @param {import("./pitch-finder").PitchSearch} next */
  function goTo(next) {
    setSearch(next);
    onFrequencyChange(currentGuess(next));
  }

  const backButton = search?.previous && (
    <button type="button" onClick={() => goTo(search.previous)} className={buttonClass}>
      Back
    </button>
  );
  const done = search !== null && isPitchSearchDone(search);

  return (
    <details className="border-t pt-1">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">
        Find my pitch
      </summary>
      <div className="mt-3 flex flex-col gap-3 text-sm">
        {!playing && <p className="opacity-75">Press Play first, then listen to the tone.</p>}
        {search === null && (
          <>
            <p>
              Compare the tone with your ringing and answer {PITCH_FINDER_STEPS} times. Keep the
              volume low.
            </p>
            <button
              type="button"
              onClick={() => goTo(startPitchSearch())}
              className={`${buttonClass} self-start`}
            >
              Start
            </button>
          </>
        )}
        {search !== null && !done && (
          <>
            <p>
              Step {search.step + 1} of {PITCH_FINDER_STEPS}: is your ringing higher or lower than
              this tone?
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => goTo(answerPitchSearch(search, "lower"))}
                className={buttonClass}
              >
                Ringing is lower
              </button>
              <button
                type="button"
                onClick={() => goTo(answerPitchSearch(search, "higher"))}
                className={buttonClass}
              >
                Ringing is higher
              </button>
              <button
                type="button"
                onClick={() => setSearch({ ...search, step: PITCH_FINDER_STEPS, previous: search })}
                className={buttonClass}
              >
                Sounds the same
              </button>
              {backButton}
            </div>
          </>
        )}
        {done && (
          <>
            <p>
              Closest match: <strong>{Math.round(frequency)} Hz</strong>. Fine-tune it with − / +
              above. A tone an octave away can sound much the same, so compare these too:
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={frequency / 2 < FREQUENCY_RANGE.min}
                onClick={() => onFrequencyChange(frequency / 2)}
                className={buttonClass}
              >
                Try an octave lower
              </button>
              <button
                type="button"
                disabled={frequency * 2 > FREQUENCY_RANGE.max}
                onClick={() => onFrequencyChange(frequency * 2)}
                className={buttonClass}
              >
                Try an octave higher
              </button>
              {backButton}
              <button type="button" onClick={() => setSearch(null)} className={buttonClass}>
                Start over
              </button>
            </div>
          </>
        )}
      </div>
    </details>
  );
}
