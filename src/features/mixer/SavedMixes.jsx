import { useId, useState } from "react";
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
 */
export function SavedMixes({ mixes, onSave, onLoad, onDelete, current = null, shareUrl }) {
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
            className="h-9 rounded-md border bg-transparent px-2"
          />
        </div>
        <button
          type="submit"
          disabled={!normalizeMixName(name)}
          className="h-9 shrink-0 rounded-md border px-3 text-sm disabled:opacity-40"
        >
          {willReplace ? "Replace" : "Save current mix"}
        </button>
      </form>
      {shareUrl && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={copyShareUrl}
            className="self-start rounded-md border px-3 py-1.5 text-sm"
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
                className="h-9 rounded-md border bg-transparent px-2"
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
      {mixes.length > 0 && (
        <ul className="flex flex-col gap-2">
          {mixes.map(({ name: mixName }) => (
            <li key={mixName} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onLoad(mixName)}
                aria-label={`Load ${mixName}`}
                aria-current={mixName === current ? "true" : undefined}
                className="min-w-0 flex-1 truncate rounded-md border px-3 py-1.5 text-left aria-current:border-accent"
              >
                {mixName}
                {mixName === current && <span className="text-sm opacity-75"> · loaded</span>}
              </button>
              <button
                type="button"
                onClick={() => onDelete(mixName)}
                aria-label={`Delete ${mixName}`}
                className="shrink-0 rounded-md border px-3 py-1.5 text-sm"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
