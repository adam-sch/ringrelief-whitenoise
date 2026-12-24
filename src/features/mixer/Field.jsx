import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import { SOUNDS } from "@/data/sounds";
import { MASTER } from "./facets";
import { rowHeight } from "./row-height";
import { Thread } from "./Thread";
import { usePresence } from "./use-presence";

const ORDER = SOUNDS.map((sound) => sound.id);

/** Matches the time a thread takes to close up in loom.css. */
const LEAVE_MS = 600;

/** How often the threads follow the drift, ms; CSS eases between two looks. */
const BREATHE_MS = 500;

/**
 * The mix as a picture: one thread for every sound that is on, sharing the height.
 *
 * @param {object} props
 * @param {string[]} props.ids the sounds to show
 * @param {import("./mixer-state").MixerState} props.state
 * @param {import("./facets").Held} props.held
 * @param {(held: import("./facets").Held) => void} props.onHold
 * @param {(id: string) => object} props.bind the drag and change handlers of a sound's level
 * @param {() => Record<string, number>} props.readDrift
 * @param {() => void} props.onPick opens the sounds
 */
export function Field({ ids, state, held, onHold, bind, readDrift, onPick }) {
  const listRef = useRef(/** @type {HTMLUListElement | null} */ (null));
  const rows = usePresence(ids, ORDER, LEAVE_MS);

  // Measured before the first paint, and again whenever the picture gets another size.
  const count = ids.length;
  const isEmpty = rows.length === 0;
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    function share() {
      const height = rowHeight(Math.max(1, count), list.clientHeight);
      list.style.setProperty("--row", `${height}px`);
      list.toggleAttribute("data-more", height * count > list.clientHeight + 1);
    }
    share();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(share);
    observer.observe(list);
    return () => observer.disconnect();
  }, [count, isEmpty]);

  // The threads swell and thin with the drift that is really playing, read from the audio
  // engine. Written to the elements directly: it is only for show, so React needn't render.
  const breathe = useEffectEvent(() => {
    if (document.hidden) return;
    const levels = readDrift();
    for (const row of listRef.current?.children ?? []) {
      row.style.setProperty("--drift", String(levels[row.dataset.id] ?? 1));
    }
  });
  const drifting = state.drift && state.playing;
  useEffect(() => {
    if (!drifting) return;
    const timer = setInterval(() => breathe(), BREATHE_MS);
    return () => clearInterval(timer);
  }, [drifting]);

  // Keep what is in hand in view when there are more threads than fit.
  useEffect(() => {
    if (held.id === MASTER) return;
    const row = listRef.current?.querySelector(`[data-id="${CSS.escape(held.id)}"]`);
    row?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [held.id]);

  if (isEmpty) {
    return (
      <div className="field field-empty">
        <p>No sounds are on.</p>
        <button type="button" onClick={onPick}>
          Pick some
        </button>
      </div>
    );
  }

  return (
    <ul ref={listRef} aria-label="Sounds that are on" className="field">
      {rows.map(({ id, leaving }) => {
        const sound = SOUNDS.find((entry) => entry.id === id);
        const settings = state.sounds[id];
        const level = Number((settings.volume * 100).toFixed(6));
        const isHeld = held.id === id;
        return (
          <li
            key={id}
            data-id={id}
            className="row"
            data-leaving={leaving ? "" : undefined}
            data-off={settings.enabled ? undefined : ""}
            inert={leaving}
          >
            <Thread
              label={`${sound.label} level`}
              name={sound.label}
              value={level}
              text={settings.enabled ? undefined : "Off"}
              held={isHeld}
              onHold={() => onHold({ id, facet: "level" })}
              {...bind(id)}
            >
              {sound.kind === "tone" && (
                <button
                  type="button"
                  aria-pressed={isHeld && held.facet === "frequency"}
                  aria-label={`Pitch, ${Math.round(settings.frequency)} Hz`}
                  className="thread-pitch"
                  onClick={(event) => {
                    event.stopPropagation(); // the thread around it would take the level
                    onHold({ id, facet: "frequency" });
                  }}
                >
                  {Math.round(settings.frequency)} Hz
                </button>
              )}
            </Thread>
          </li>
        );
      })}
    </ul>
  );
}
