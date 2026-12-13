import { useState } from "react";
import { SOUNDS } from "@/data/sounds";
import { SoundBrowser } from "./SoundBrowser";
import {
  categoriesWithSounds,
  isStarred,
  loadStars,
  mainScreenSounds,
  soundsIn,
  storeStars,
} from "./sound-browser";

/**
 * The Sounds section of the main screen: per category, its starred sounds plus any
 * other sound that is on, as on/off chips, and "N more" to open the full list in the
 * sound browser on that category.
 *
 * @param {object} props
 * @param {(id: string) => boolean} props.isOn
 * @param {(id: string) => void} props.onToggle
 */
export function SoundsSection({ isOn, onToggle }) {
  // Lazy initial state: loadStars runs once, on the first render, not on every render.
  const [stars, setStars] = useState(loadStars);
  const [browser, setBrowser] = useState({
    open: false,
    category: /** @type {string|null} */ (null),
  });

  /** @param {import("@/data/sounds").Sound} sound */
  function toggleStar(sound) {
    const next = { ...stars };
    const starred = !isStarred(sound, stars);
    if (starred === isStarred(sound, {})) {
      delete next[sound.id]; // back to the default: nothing to remember
    } else {
      next[sound.id] = starred;
    }
    setStars(next);
    storeStars(next);
  }

  return (
    <section aria-labelledby="sounds-heading" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="sounds-heading" className="text-lg font-semibold">
          Sounds
        </h2>
        <button
          type="button"
          onClick={() => setBrowser({ open: true, category: null })}
          className="min-h-10 rounded-full border px-3.5 text-sm"
        >
          Browse all {SOUNDS.length}
        </button>
      </div>
      {categoriesWithSounds().map((category) => {
        const { shown, hidden } = mainScreenSounds(category.id, stars, isOn);
        const headingId = `category-${category.id}`;
        return (
          <div
            key={category.id}
            role="group"
            aria-labelledby={headingId}
            className="flex flex-col gap-2"
          >
            <h3 id={headingId} className="flex items-baseline justify-between font-medium">
              {category.label}
              {hidden > 0 && (
                <span className="font-sans text-xs font-normal text-muted">
                  {soundsIn(category.id).length} sounds
                </span>
              )}
            </h3>
            <div className="flex flex-wrap gap-2">
              {shown.map((sound) => (
                <button
                  key={sound.id}
                  type="button"
                  aria-pressed={isOn(sound.id)}
                  onClick={() => onToggle(sound.id)}
                  className="min-h-10 rounded-full border px-3.5 py-1.5 text-left text-sm aria-pressed:border-accent aria-pressed:bg-chip-on aria-pressed:text-chip-on-ink"
                >
                  {sound.label}
                </button>
              ))}
              {hidden > 0 && (
                <button
                  type="button"
                  onClick={() => setBrowser({ open: true, category: category.id })}
                  className="min-h-10 rounded-full border border-dashed border-ramp-mid px-3.5 py-1.5 text-sm text-muted"
                >
                  {hidden} more <span className="sr-only">{category.label} sounds</span>
                  <span aria-hidden="true"> ›</span>
                </button>
              )}
            </div>
          </div>
        );
      })}
      <SoundBrowser
        open={browser.open}
        category={browser.category}
        onCategoryChange={(category) => setBrowser({ open: true, category })}
        onClose={() => setBrowser((current) => ({ ...current, open: false }))}
        isOn={isOn}
        onToggle={onToggle}
        isStarred={(sound) => isStarred(sound, stars)}
        onStarToggle={toggleStar}
      />
    </section>
  );
}
