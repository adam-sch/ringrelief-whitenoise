import { useDeferredValue, useEffect, useRef, useState } from "react";
import { LICENSES } from "@/data/licenses";
import { SOUNDS } from "@/data/sounds";
import {
  categoriesWithSounds,
  isStarred,
  searchSounds,
  soundsIn,
  withStar,
} from "../sound-browser";
import { Panel } from "./Panel";

/** The view of starred sounds; every other view is a category's id, or null for all. */
const STARRED = "starred";

/**
 * Every sound: search, a view per category, and a row per sound that turns it on or off,
 * with a star. Opens on the starred sounds.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {(id: string) => boolean} props.isOn
 * @param {(id: string) => void} props.onToggle
 * @param {import("../sound-browser").Stars} props.stars
 * @param {(change: (stars: import("../sound-browser").Stars) => import("../sound-browser").Stars) => void} props.onStarsChange
 * @param {import("react").ReactNode} [props.credits] shown after the last sound
 */
export function SoundsPanel({ open, onClose, credits, ...sounds }) {
  return (
    <Panel open={open} title="Sounds" onClose={onClose}>
      <Sounds {...sounds}>{credits}</Sounds>
    </Panel>
  );
}

function Sounds({ isOn, onToggle, stars, onStarsChange, children }) {
  const [view, setView] = useState(/** @type {string | null} */ (STARRED));
  const [query, setQuery] = useState("");

  // What the starred view shows is settled when it opens, so a sound that is turned off
  // or loses its star stays where it was, and a slip can be put right with a second tap.
  const starredOrOn = () =>
    new Set(SOUNDS.filter((sound) => isStarred(sound, stars) || isOn(sound.id)).map((s) => s.id));
  const [kept, setKept] = useState(starredOrOn);

  /** @param {string | null} next */
  function show(next) {
    if (next === STARRED) setKept(starredOrOn());
    setView(next);
    setQuery("");
  }

  const listRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const viewsRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  useEffect(() => {
    listRef.current.scrollTop = 0;
    viewsRef.current
      .querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [view]);

  // Typing stays smooth: the list may lag a letter behind.
  const search = useDeferredValue(query);
  const found =
    view === STARRED
      ? SOUNDS.filter((sound) => kept.has(sound.id) || isOn(sound.id))
      : searchSounds(search, view);

  return (
    <div className="sounds">
      <input
        type="search"
        value={query}
        onChange={(event) => {
          // A new search looks everywhere; a category can still narrow it afterwards.
          if (!query && view !== null) setView(null);
          setQuery(event.target.value);
        }}
        aria-label="Search sounds"
        placeholder={`Search ${SOUNDS.length} sounds`}
        className="panel-field"
      />
      <div ref={viewsRef} role="group" aria-label="Category" className="views">
        <View pressed={view === STARRED} onClick={() => show(STARRED)}>
          Starred
        </View>
        <View pressed={view === null} onClick={() => setView(null)}>
          All
        </View>
        {categoriesWithSounds().map((category) => (
          <View
            key={category.id}
            pressed={view === category.id}
            onClick={() => setView(category.id)}
          >
            {category.short}
          </View>
        ))}
      </div>
      <div ref={listRef} className="panel-scroll">
        {found.length === 0 && <p className="panel-note">No sounds match “{search}”.</p>}
        {categoriesWithSounds(found).map((category) => (
          <section key={category.id} aria-labelledby={`sounds-${category.id}`}>
            <h3 id={`sounds-${category.id}`}>{category.label}</h3>
            <ul>
              {soundsIn(category.id, found).map((sound) => (
                <SoundRow
                  key={sound.id}
                  sound={sound}
                  on={isOn(sound.id)}
                  starred={isStarred(sound, stars)}
                  onToggle={() => onToggle(sound.id)}
                  onStarToggle={() => {
                    const starred = !isStarred(sound, stars);
                    onStarsChange((current) => withStar(current, sound, starred));
                  }}
                />
              ))}
            </ul>
          </section>
        ))}
        {children}
      </div>
    </div>
  );
}

/** @param {{ pressed: boolean, onClick: () => void, children: import("react").ReactNode }} props */
function View({ pressed, onClick, children }) {
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick} className="panel-word">
      {children}
    </button>
  );
}

/**
 * @param {object} props
 * @param {import("@/data/sounds").Sound} props.sound
 * @param {boolean} props.on
 * @param {boolean} props.starred
 * @param {() => void} props.onToggle
 * @param {() => void} props.onStarToggle
 */
function SoundRow({ sound, on, starred, onToggle, onStarToggle }) {
  const { id, label } = sound;
  const credit =
    sound.kind === "recording"
      ? `${sound.credit.author} · ${LICENSES[sound.credit.license].name}`
      : null;
  return (
    <li className="sound-row">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={`sound-${id}`}
        aria-describedby={credit ? `credit-${id}` : undefined}
        onClick={onToggle}
        className="sound-switch"
      >
        <span className="sound-words">
          <span id={`sound-${id}`}>{label}</span>
          {credit && (
            <span id={`credit-${id}`} className="sound-credit">
              {credit}
            </span>
          )}
        </span>
        <span aria-hidden="true" className={on ? "panel-state" : "panel-state sound-plus"}>
          {on ? "On" : "+"}
        </span>
      </button>
      <button
        type="button"
        aria-pressed={starred}
        aria-label={`Star ${label}`}
        onClick={onStarToggle}
        className="star"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3.400c.9 4.900 3.200 7.300 8.100 8.600-4.900 1.300-7.200 3.700-8.100 8.600-.9-4.900-3.200-7.300-8.100-8.600 4.900-1.300 7.200-3.700 8.100-8.600z" />
        </svg>
      </button>
    </li>
  );
}
