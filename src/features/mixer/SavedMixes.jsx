import { Fragment, useId, useState } from "react";
import { BackupControls } from "./panels/BackupControls";
import { RecentChange } from "./RecentChange";
import { MAX_MIX_NAME_LENGTH, normalizeMixName } from "./saved-mixes";

/**
 * Save the current mix under a name, and load or delete saved ones.
 *
 * @param {object} props
 * @param {import("./saved-mixes").SavedMix[]} props.mixes
 * @param {(name: string) => void} props.onSave
 * @param {(name: string) => void} props.onLoad
 * @param {string | null} [props.current] the mix last loaded
 * @param {string} [props.shareUrl] a link that opens the app with the current mix
 * @param {(name: string) => void} props.onDelete
 * @param {import("./RecentChange").Recent | null} [props.recent] the last load, delete or restore
 * @param {() => void} props.onUndo
 * @param {() => string} props.onBackup see BackupControls
 * @param {(text: string) => void} props.onRestore see BackupControls
 */
export function SavedMixes({
  mixes,
  onSave,
  onLoad,
  onDelete,
  recent = null,
  onUndo,
  onBackup,
  onRestore,
  current = null,
  shareUrl,
}) {
  const [copyStatus, setCopyStatus] = useState(
    /** @type {"idle" | "copied" | "failed"} */ ("idle"),
  );

  async function copyShareUrl() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  }

  const deletedAt = recent?.kind === "deleted" ? Math.min(recent.undo.index, mixes.length) : -1;
  const recentRow = recent && (
    <li>
      <RecentChange recent={recent} onUndo={onUndo} />
    </li>
  );

  const inputId = useId();
  const [name, setName] = useState("");
  const willReplace = mixes.some(
    (saved) => saved.name.toLowerCase() === normalizeMixName(name).toLowerCase(),
  );

  /** @param {import("react").FormEvent<HTMLFormElement>} event */
  function handleSubmit(event) {
    event.preventDefault();
    if (!normalizeMixName(name)) return;
    onSave(name);
    setName("");
  }

  return (
    <section aria-labelledby={`${inputId}-heading`} className="flex flex-col gap-3">
      <h2 id={`${inputId}-heading`} className="text-lg font-semibold">
        Saved mixes
      </h2>
      <form onSubmit={handleSubmit} className="flex items-end gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={inputId} className="text-sm">
            Mix name
          </label>
          <input
            id={inputId}
            value={name}
            maxLength={MAX_MIX_NAME_LENGTH}
            onChange={(event) => setName(event.target.value)}
            className="h-11 rounded-md border bg-transparent px-2"
          />
        </div>
        <button
          type="submit"
          disabled={!normalizeMixName(name)}
          className="h-11 shrink-0 rounded-md border px-3 text-sm disabled:opacity-40"
        >
          {willReplace ? "Replace" : "Save current mix"}
        </button>
      </form>
      {shareUrl && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={copyShareUrl}
            className="min-h-11 self-start rounded-md border px-3 text-sm"
          >
            Copy link to current mix
          </button>
          <p aria-live="polite" className="text-sm opacity-75">
            {copyStatus === "copied" &&
              "Link copied. Open it on another device to load this mix there."}
          </p>
          {copyStatus === "failed" && (
            <label className="flex flex-col gap-1 text-sm">
              Copy this link:
              <input
                readOnly
                value={shareUrl}
                onFocus={(event) => event.target.select()}
                className="h-11 rounded-md border bg-transparent px-2"
              />
            </label>
          )}
        </div>
      )}
      {mixes.length > 1 && (
        <p className="text-sm opacity-75">
          The lock screen&apos;s previous / next buttons step through these mixes.
        </p>
      )}
      {(mixes.length > 0 || deletedAt !== -1) && (
        <ul className="flex flex-col gap-2">
          {mixes.map(({ name: mixName }, index) => (
            <Fragment key={mixName}>
              {index === deletedAt && recentRow}
              <li className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onLoad(mixName)}
                  aria-label={`Load ${mixName}`}
                  aria-current={mixName === current ? "true" : undefined}
                  className="min-h-11 min-w-0 flex-1 truncate rounded-md border px-3 text-left aria-current:border-accent"
                >
                  {mixName}
                  {mixName === current && <span className="text-sm opacity-75"> · loaded</span>}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(mixName)}
                  aria-label={`Delete ${mixName}`}
                  className="min-h-11 shrink-0 rounded-md border px-3 text-sm"
                >
                  Delete
                </button>
              </li>
              {recent?.kind === "loaded" &&
                recent.source === "saved" &&
                recent.name === mixName &&
                recentRow}
            </Fragment>
          ))}
          {deletedAt === mixes.length && recentRow}
        </ul>
      )}
      <BackupControls onBackup={onBackup} onRestore={onRestore} recent={recent} onUndo={onUndo} />
    </section>
  );
}
