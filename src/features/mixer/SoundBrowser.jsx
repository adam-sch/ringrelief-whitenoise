import { useEffect, useId, useRef, useState } from "react";
import { LICENSES } from "@/data/licenses";
import { SOUNDS } from "@/data/sounds";
import { categoriesWithSounds, searchSounds, soundsIn } from "./sound-browser";

/**
 * Every sound, in a sheet that slides up over the mixer: search, a filter per category,
 * and a row per sound with a star (show it on the main screen) and an on/off switch.
 *
 * A native modal `<dialog>`: the browser traps focus inside it, closes it on Escape and
 * makes the page behind inert. React doesn't manage that state, so an effect calls
 * `showModal()` / `close()` whenever the `open` prop changes, and the dialog's `close`
 * event (Escape, Done, a tap on the backdrop) reports back through `onClose`.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {string | null} props.category the category filter, or `null` for all
 * @param {(category: string | null) => void} props.onCategoryChange
 * @param {() => void} props.onClose
 * @param {(id: string) => boolean} props.isOn
 * @param {(id: string) => void} props.onToggle
 * @param {(sound: import("@/data/sounds").Sound) => boolean} props.isStarred
 * @param {(sound: import("@/data/sounds").Sound) => void} props.onStarToggle
 */
export function SoundBrowser({
  open,
  category,
  onCategoryChange,
  onClose,
  isOn,
  onToggle,
  isStarred,
  onStarToggle,
}) {
  const dialogRef = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const [query, setQuery] = useState("");
  const headingId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && !dialog.open) {
      // jsdom (tests) has no showModal; the attribute alone shows the dialog there.
      if (dialog.showModal) dialog.showModal();
      else dialog.setAttribute("open", "");
    } else if (!open && dialog.open) {
      if (dialog.close) dialog.close();
      else dialog.removeAttribute("open");
    }
  }, [open]);

  // Bring the selected category's filter into view, e.g. when "N more" opens the sheet
  // on a category whose filter sits past the edge of the scrolling row.
  const filtersRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  useEffect(() => {
    if (open) {
      filtersRef.current
        ?.querySelector('[aria-pressed="true"]')
        ?.scrollIntoView?.({ block: "nearest", inline: "center" });
    }
  }, [open, category]);

  function handleClose() {
    setQuery("");
    onClose();
  }

  const matches = searchSounds(query, category);
  const groups = categoriesWithSounds(matches).map((c) => ({
    ...c,
    sounds: soundsIn(c.id, matches),
  }));

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onClose={handleClose}
      // A click on the dialog element itself, not its content, is a click on the backdrop.
      onClick={(event) => event.target === event.currentTarget && dialogRef.current.close?.()}
      className="sheet card"
    >
      <div className="flex h-full flex-col gap-3 px-4 pt-3">
        <div aria-hidden="true" className="h-1 w-10 self-center rounded-full bg-ramp-mid" />
        <div className="flex items-center justify-between">
          <h2 id={headingId} className="text-xl">
            All sounds
          </h2>
          <button
            type="button"
            onClick={() => (dialogRef.current.close ? dialogRef.current.close() : handleClose())}
            className="min-h-11 rounded-full bg-chip-on px-5 text-sm font-semibold text-chip-on-ink"
          >
            Done
          </button>
        </div>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search sounds"
          placeholder={`Search ${SOUNDS.length} sounds`}
          className="h-11 rounded-xl border bg-card px-3.5 text-sm placeholder:text-muted"
        />
        <div
          ref={filtersRef}
          role="group"
          aria-label="Category"
          className="-mx-4 flex shrink-0 gap-2 overflow-x-auto px-4 pb-1"
        >
          <FilterChip pressed={category === null} onClick={() => onCategoryChange(null)}>
            All {SOUNDS.length}
          </FilterChip>
          {categoriesWithSounds().map((c) => (
            <FilterChip
              key={c.id}
              pressed={category === c.id}
              onClick={() => onCategoryChange(c.id)}
            >
              {c.short} {soundsIn(c.id).length}
            </FilterChip>
          ))}
        </div>
        <div className="-mx-4 flex-1 overflow-y-auto overscroll-contain px-4 pb-6">
          {groups.length === 0 && (
            <p className="py-6 text-center text-sm text-muted">No sounds match “{query}”.</p>
          )}
          {groups.map((group) => (
            <section key={group.id} aria-labelledby={`browse-${group.id}`}>
              <h3
                id={`browse-${group.id}`}
                className="sticky top-0 z-10 bg-card pt-3 pb-1.5 text-base"
              >
                {group.label}
              </h3>
              <ul>
                {group.sounds.map((sound) => (
                  <SoundRow
                    key={sound.id}
                    sound={sound}
                    on={isOn(sound.id)}
                    starred={isStarred(sound)}
                    onToggle={() => onToggle(sound.id)}
                    onStarToggle={() => onStarToggle(sound)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </dialog>
  );
}

/** @param {{ pressed: boolean, onClick: () => void, children: import("react").ReactNode }} props */
function FilterChip({ pressed, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="min-h-9 shrink-0 rounded-full border px-3.5 text-sm whitespace-nowrap aria-pressed:border-accent aria-pressed:bg-chip-on aria-pressed:text-chip-on-ink"
    >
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
  const credit =
    sound.kind === "recording"
      ? `${sound.credit.author} · ${LICENSES[sound.credit.license].name}`
      : null;
  return (
    <li className="flex min-h-14 items-center gap-1 border-b border-line/60 py-1.5 last:border-b-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm leading-snug">{sound.label}</span>
        {credit && <span className="text-xs text-muted">{credit}</span>}
      </div>
      <button
        type="button"
        aria-pressed={starred}
        aria-label={`Show ${sound.label} on the main screen`}
        onClick={onStarToggle}
        className="size-11 shrink-0 rounded-lg text-xl text-muted/70 aria-pressed:text-star"
      >
        <span aria-hidden="true">{starred ? "★" : "☆"}</span>
      </button>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={sound.label}
        onClick={onToggle}
        className="switch"
      />
    </li>
  );
}
