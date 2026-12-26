import { useDeferredValue, useState } from "react";
import { SOUNDS } from "@/data/sounds";
import { SoundCredit } from "@/features/credits/SoundCredit";
import {
  categoriesWithSounds,
  isStarred,
  searchSounds,
  soundsIn,
  withStar,
} from "../sound-browser";
import { useCloseRequest } from "../use-close-request";
import { Panel } from "./Panel";
import { StarButton } from "./StarButton";

/** The view of starred sounds; every other view is a category's id, or null for the menu. */
const STARRED = "starred";

const CATEGORY_LIST = categoriesWithSounds();

/**
 * Every sound: first the categories and a search, then the sounds of one category, each with
 * a row that turns it on or off. What else there is to a sound, its star and its credit, is
 * in its details, one at a time.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {(id: string) => boolean} props.isOn
 * @param {(id: string) => void} props.onToggle
 * @param {import("../sound-browser").Stars} props.stars
 * @param {(change: (stars: import("../sound-browser").Stars) => import("../sound-browser").Stars) => void} props.onStarsChange
 */
export function SoundsPanel({ open, onClose, ...sounds }) {
  const [view, setView] = useState(/** @type {string | null} */ (null));
  const [query, setQuery] = useState("");
  const [wasOpen, setWasOpen] = useState(open);
  const [visit, setVisit] = useState(0);
  if (open !== wasOpen) {
    setWasOpen(open);
    // It opens on the menu, with nothing searched for.
    if (open) {
      setView(null);
      setQuery("");
      setVisit(visit + 1);
    }
  }
  const isInside = open && view !== null;
  // On top of the panel's own: Back goes to the menu first.
  useCloseRequest(isInside, () => setView(null));
  const category = CATEGORY_LIST.find(({ id }) => id === view);
  return (
    <Panel
      open={open}
      full
      title={category?.label ?? (view === STARRED ? "Starred" : "Sounds")}
      back="Sounds"
      onBack={isInside ? () => setView(null) : undefined}
      onClose={onClose}
      top={
        view === null && (
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search sounds"
            placeholder={`Search ${SOUNDS.length} sounds`}
            className="panel-field sounds-search"
          />
        )
      }
    >
      <Sounds key={visit} view={view} onView={setView} query={query} {...sounds} />
    </Panel>
  );
}

function Sounds({ view, onView, query, isOn, onToggle, stars, onStarsChange }) {
  const [detailed, setDetailed] = useState(/** @type {string | null} */ (null));
  // On a phone the menu has only the common categories at first (lists.css); a larger screen
  // shows all of them, and no "More".
  const [all, setAll] = useState(false);

  // What the starred view shows is settled when it opens, so a sound that is turned off
  // or loses its star stays where it was, and a slip can be put right with a second tap.
  const [kept, setKept] = useState(/** @type {Set<string>} */ (new Set()));

  /** @param {string} next */
  function show(next) {
    if (next === STARRED) {
      const shown = SOUNDS.filter((sound) => isStarred(sound, stars) || isOn(sound.id));
      setKept(new Set(shown.map((sound) => sound.id)));
    }
    setDetailed(null);
    onView(next);
  }

  // Typing stays smooth: the list may lag a letter behind.
  const search = useDeferredValue(query).trim();
  let found = [];
  if (view === STARRED) found = SOUNDS.filter((sound) => kept.has(sound.id) || isOn(sound.id));
  else if (view !== null) found = soundsIn(view);
  else if (search) found = searchSounds(search, null);
  const groups = categoriesWithSounds(found);

  return (
    <div className="sounds">
      {view === null && !search && (
        <div
          key="menu"
          role="group"
          aria-label="Category"
          data-all={all ? "" : undefined}
          className="categories panel-arrive"
        >
          <button type="button" onClick={() => show(STARRED)}>
            Starred
          </button>
          {CATEGORY_LIST.map(({ id, short, common }) => (
            <button
              key={id}
              type="button"
              data-rare={common || soundsIn(id).some((sound) => isOn(sound.id)) ? undefined : ""}
              onClick={() => show(id)}
              style={{ "--dye": `var(--dye-${id}, var(--bar))` }}
            >
              {short}
              {soundsIn(id).some((sound) => isOn(sound.id)) && (
                <>
                  <i aria-hidden="true" className="lamp" />
                  <span className="sr-only">, on</span>
                </>
              )}
            </button>
          ))}
          <button
            type="button"
            aria-expanded={all}
            onClick={() => setAll(!all)}
            className="categories-more"
          >
            {all ? "Less" : "More"}
          </button>
        </div>
      )}
      {search && view === null && found.length === 0 && (
        <p className="panel-note">No sounds match “{search}”.</p>
      )}
      {groups.map((category) => (
        <section
          key={`${view}-${category.id}`}
          aria-label={category.label}
          className="panel-arrive"
        >
          {/* One category's name is the title of the screen already. */}
          {category.id !== view && <h3>{category.label}</h3>}
          <ul>
            {soundsIn(category.id, found).map((sound) => (
              <SoundRow
                key={sound.id}
                sound={sound}
                on={isOn(sound.id)}
                starred={isStarred(sound, stars)}
                detailed={detailed === sound.id}
                onToggle={() => onToggle(sound.id)}
                onDetailsToggle={() =>
                  setDetailed((current) => (current === sound.id ? null : sound.id))
                }
                onStarToggle={() => {
                  const starred = !isStarred(sound, stars);
                  onStarsChange((current) => withStar(current, sound, starred));
                }}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** A ref: what has just opened near the end of the list scrolls into sight. */
function easeIntoView(element) {
  const isStill = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true;
  element?.scrollIntoView({ block: "nearest", behavior: isStill ? "auto" : "smooth" });
}

/**
 * @param {object} props
 * @param {import("@/data/sounds").Sound} props.sound
 * @param {boolean} props.on
 * @param {boolean} props.starred
 * @param {boolean} props.detailed
 * @param {() => void} props.onToggle
 * @param {() => void} props.onStarToggle
 * @param {() => void} props.onDetailsToggle
 */
function SoundRow({ sound, on, starred, detailed, onToggle, onStarToggle, onDetailsToggle }) {
  const { id, label } = sound;
  return (
    <li className="sound-row" style={{ "--dye": `var(--dye-${sound.category}, var(--bar))` }}>
      <div className="sound-line">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={label}
          onClick={onToggle}
          className="sound-switch"
        >
          <span>{label}</span>
          <span aria-hidden="true" className={on ? "panel-state" : "panel-state sound-plus"}>
            {on ? "On" : "+"}
          </span>
        </button>
        <button
          type="button"
          aria-expanded={detailed}
          aria-controls={detailed ? `details-${id}` : undefined}
          aria-label={`Details of ${label}`}
          onClick={onDetailsToggle}
          className="sound-more"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m7 10 5 5 5-5" />
          </svg>
        </button>
      </div>
      {detailed && (
        <div id={`details-${id}`} ref={easeIntoView} className="sound-details panel-arrive">
          <StarButton label={label} starred={starred} onToggle={onStarToggle} />
          <SoundCredit sound={sound} />
        </div>
      )}
    </li>
  );
}
