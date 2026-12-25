import { useLayoutEffect, useRef } from "react";
import { SOUNDS } from "@/data/sounds";
import { Bar } from "./Bar";
import { prefersStill } from "./motion";
import { isEarly, markMoving, refreshRows } from "./row-room";
import { usePresence } from "./use-presence";

const ORDER = SOUNDS.map((sound) => sound.id);

/** Matches the time a row takes to fold away (`--duration-fold`), ms. */
const FOLD_MS = 460;

/** The second tap of a double tap may be this late, ms. */
const DOUBLE_TAP_MS = 600;

/**
 * The mix: a row for every sound that is on, and for the pure tone one for its pitch as well.
 * A sound that was turned off a moment ago keeps its place, with the way back.
 *
 * @param {object} props
 * @param {string[]} props.ids the sounds that are on, or were a moment ago
 * @param {import("./mixer-state").MixerState} props.state
 * @param {(id: string, facet: import("./facets").Facet) => object} props.bind see `Bar`
 * @param {(id: string) => void} props.onTurnOn
 * @param {() => void} props.onPick opens the sounds
 */
export function Rows({ ids, state, bind, onTurnOn, onPick }) {
  const listRef = useRef(/** @type {HTMLUListElement | null} */ (null));
  const rows = usePresence(ids, ORDER, FOLD_MS);
  const key = ids.join();
  const lastKey = useRef(key);

  useLayoutEffect(() => {
    if (lastKey.current === key) return;
    lastKey.current = key;
    if (!listRef.current) return;
    // The others are on their way to a new place, so a touch may be meant for the old one.
    if (!prefersStill()) markMoving(listRef.current.querySelectorAll("[data-row]"), FOLD_MS);
    refreshRows(listRef.current);
  }, [key]);

  if (rows.length === 0) {
    return (
      <div className="rows-empty" data-place="rows">
        <p>No sounds are on.</p>
        <button type="button" onClick={onPick}>
          Pick some
        </button>
      </div>
    );
  }

  return (
    <ul
      ref={listRef}
      aria-label="Sounds that are on"
      className="rows"
      data-place="rows"
      data-room="list"
    >
      {rows.map(({ id, leaving }) => (
        <li key={id} className="sound" data-leaving={leaving ? "" : undefined} inert={leaving}>
          <SoundRows
            id={id}
            on={state.sounds[id].enabled}
            steady={state.sounds[id].steady}
            bind={bind}
            onTurnOn={onTurnOn}
          />
        </li>
      ))}
    </ul>
  );
}

/** One sound's rows, and what is there instead of them while it is off. */
function SoundRows({ id, on, steady, bind, onTurnOn }) {
  const { label, kind } = SOUNDS.find((sound) => sound.id === id);
  const turnedAt = useRef(-Infinity);
  const wasOn = useRef(on);
  useLayoutEffect(() => {
    if (wasOn.current !== on) turnedAt.current = performance.now();
    wasOn.current = on;
  }, [on]);

  /** @param {import("react").MouseEvent<HTMLElement>} event */
  function handleTurnOn(event) {
    // Neither the end of a double tap on "Turn off", nor a touch that was meant for a row
    // which has moved away meanwhile.
    if (event.detail > 1 && performance.now() - turnedAt.current < DOUBLE_TAP_MS) return;
    if (isEarly(event.currentTarget)) return;
    onTurnOn(id);
  }

  return (
    <div className="sound-rows" data-off={on ? undefined : ""}>
      <div className="sound-bars" inert={!on}>
        <Bar bind={bind(id, "level")} drift={steady ? undefined : id} />
        {kind === "tone" && <Bar bind={bind(id, "frequency")} />}
      </div>
      {!on && (
        <button
          type="button"
          className="turn-on"
          data-row=""
          aria-label={`Turn on ${label}`}
          onClick={handleTurnOn}
        >
          <span>{label}</span>
          <span>Turn on</span>
        </button>
      )}
    </div>
  );
}
