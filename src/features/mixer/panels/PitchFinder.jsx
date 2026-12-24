import { FREQUENCY_RANGE } from "../mixer-state";
import {
  answerPitchSearch,
  currentGuess,
  isPitchSearchDone,
  PITCH_FINDER_STEPS,
  startPitchSearch,
} from "../pitch-finder";

/**
 * A guided "higher or lower?" search that sets the pure tone to the pitch of a ringing.
 *
 * @param {object} props
 * @param {number} props.frequency the tone's current frequency, Hz
 * @param {(hz: number) => void} props.onFrequencyChange
 * @param {boolean} props.playing
 * @param {import("../pitch-finder").PitchSearch | null} props.search null when not started
 * @param {(search: import("../pitch-finder").PitchSearch | null) => void} props.onSearch
 */
export function PitchFinder({ frequency, onFrequencyChange, playing, search, onSearch }) {
  /** @param {import("../pitch-finder").PitchSearch} next */
  function goTo(next) {
    onSearch(next);
    onFrequencyChange(currentGuess(next));
  }

  const backButton = search?.previous && (
    <button type="button" onClick={() => goTo(search.previous)} className="panel-word">
      Back
    </button>
  );
  const done = search !== null && isPitchSearchDone(search);

  return (
    <section aria-label="Find my pitch" className="finder">
      <h3>Find my pitch</h3>
      {!playing && <p className="panel-note">Press Play first, then listen to the tone.</p>}
      {search === null && (
        <>
          <p className="panel-note">
            Compare the tone with your ringing and answer {PITCH_FINDER_STEPS} times. Keep the
            volume low.
          </p>
          <button
            type="button"
            onClick={() => goTo(startPitchSearch())}
            className="panel-word panel-word-start panel-word-main"
          >
            Start
          </button>
        </>
      )}
      {search !== null && !done && (
        <>
          <div aria-hidden="true" className="finder-steps">
            {Array.from({ length: PITCH_FINDER_STEPS }, (_, step) => (
              <span key={step} data-done={step < search.step ? "" : undefined} />
            ))}
          </div>
          <p>
            Step {search.step + 1} of {PITCH_FINDER_STEPS}: is your ringing higher or lower than
            this tone?
          </p>
          <div className="panel-words">
            <button
              type="button"
              onClick={() => goTo(answerPitchSearch(search, "lower"))}
              className="panel-word panel-word-main"
            >
              Ringing is lower
            </button>
            <button
              type="button"
              onClick={() => goTo(answerPitchSearch(search, "higher"))}
              className="panel-word panel-word-main"
            >
              Ringing is higher
            </button>
            <button
              type="button"
              onClick={() => onSearch({ ...search, step: PITCH_FINDER_STEPS, previous: search })}
              className="panel-word"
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
            below. A tone an octave away can sound much the same, so compare these too:
          </p>
          <div className="panel-words">
            <button
              type="button"
              disabled={frequency / 2 < FREQUENCY_RANGE.min}
              onClick={() => onFrequencyChange(frequency / 2)}
              className="panel-word"
            >
              Try an octave lower
            </button>
            <button
              type="button"
              disabled={frequency * 2 > FREQUENCY_RANGE.max}
              onClick={() => onFrequencyChange(frequency * 2)}
              className="panel-word"
            >
              Try an octave higher
            </button>
            {backButton}
            <button type="button" onClick={() => onSearch(null)} className="panel-word">
              Start over
            </button>
          </div>
        </>
      )}
    </section>
  );
}
