/**
 * What the last load, delete, restore or notch did, shown where it happened, with a way back. There is
 * only ever one, and it goes away on the next change (see `useMixer`).
 *
 * @typedef {object} Recent
 * @property {"loaded" | "deleted" | "restored" | "notched"} kind
 * @property {"saved" | "link" | "backup"} source where the mix came from
 * @property {string | null} name the saved mix; null otherwise
 * @property {number} missing how many sounds the mix had on that no longer exist
 * @property {string} [summary] what a restore or a notch did
 * @property {RecentUndo | null} undo null when there is nothing to go back to
 *
 * @typedef {object} RecentUndo
 * @property {string | null} mixName the loaded mix's name from before
 * @property {import("./mixer-state").Mix} [mix] the current mix from before
 * @property {import("./saved-mixes").SavedMix} [entry] the deleted mix
 * @property {number} [index] where in the list it was
 * @property {import("./saved-mixes").SavedMix[]} [mixes] every saved mix before a restore
 * @property {import("./sound-browser").Stars} [stars] the stars before a restore
 *
 * @param {object} props
 * @param {Recent} props.recent
 * @param {() => void} props.onUndo
 */
export function RecentChange({ recent, onUndo }) {
  const { kind, name, missing, summary, undo } = recent;
  return (
    <div className="recent flex min-h-11 min-w-0 flex-1 items-center gap-2">
      <p role="status" className="min-w-0 flex-1 wrap-break-word">
        {summary ?? `${kind === "deleted" ? "Deleted" : "Loaded"} ${name ?? "the shared mix"}.`}
        {missing > 0 && ` ${missingSoundsText(missing)}`}
      </p>
      {undo && (
        <button type="button" onClick={onUndo} className="panel-word panel-word-main">
          Undo
        </button>
      )}
    </div>
  );
}

/** @param {number} count at least 1 */
export function missingSoundsText(count) {
  return count === 1
    ? "1 of its sounds no longer exists."
    : `${count} of its sounds no longer exist.`;
}
