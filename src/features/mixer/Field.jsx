import { useLayoutEffect, useRef } from "react";
import { SOUNDS } from "@/data/sounds";
import { rowHeight } from "./row-height";
import { Thread } from "./Thread";
import { usePresence } from "./use-presence";

const ORDER = SOUNDS.map((sound) => sound.id);

/** Matches the time a thread takes to close up in loom.css. */
const LEAVE_MS = 600;

/**
 * The mix: one slack thread for every sound that is on, sharing the height.
 *
 * @param {object} props
 * @param {string[]} props.ids the sounds that are on
 * @param {import("./mixer-state").MixerState} props.state
 * @param {string | null} props.openedId the sound that is open, or was the last to be
 * @param {(id: string) => void} props.onOpen
 * @param {(id: string) => object} props.bind the drag and change handlers of a sound's level
 * @param {() => void} props.onPick opens the sounds
 */
export function Field({ ids, state, openedId, onOpen, bind, onPick }) {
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
        return (
          <li key={id} className="row" data-leaving={leaving ? "" : undefined} inert={leaving}>
            <Thread
              id={id}
              label={`${sound.label} level`}
              name={sound.label}
              detail={sound.kind === "tone" ? `${Math.round(settings.frequency)} Hz` : undefined}
              value={Number((settings.volume * 100).toFixed(6))}
              steady={settings.steady}
              opened={id === openedId}
              onOpen={() => onOpen(id)}
              {...bind(id)}
            />
          </li>
        );
      })}
    </ul>
  );
}
