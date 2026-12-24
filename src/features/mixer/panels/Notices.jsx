import { RecentChange } from "../RecentChange";

/**
 * What needs saying above the mix: an error, a mix in the link that was opened, the last
 * change that can be undone, or that nothing can be saved. Takes no room otherwise.
 *
 * A button that makes its own notice go away takes the focus with it, so the caller
 * should move the focus somewhere near in `onReload` and `onDismiss`.
 *
 * @param {object} props
 * @param {string | null} props.error
 * @param {() => void} [props.onReload] given when the error is about something to load again
 * @param {() => void} props.onDismiss
 * @param {{ mix: unknown } | null} props.sharedLink `mix` is null if it can't be read
 * @param {() => void} props.onAcceptShared
 * @param {() => void} props.onDismissShared
 * @param {import("../RecentChange").Recent | null} [props.recent]
 * @param {() => void} props.onUndo
 * @param {boolean} props.savingFailed
 */
export function Notices({
  error,
  onReload,
  onDismiss,
  sharedLink,
  onAcceptShared,
  onDismissShared,
  recent,
  onUndo,
  savingFailed,
}) {
  if (!error && !sharedLink && !recent && !savingFailed) return null;
  return (
    <div className="notices">
      {error && (
        <div className="notice notice-problem">
          <p role="alert">{error}</p>
          {onReload && (
            <button type="button" onClick={onReload} className="panel-word">
              Try again
            </button>
          )}
          <button type="button" onClick={onDismiss} className="panel-word">
            Dismiss
          </button>
        </div>
      )}
      {sharedLink && (
        <section aria-label="Shared mix" className="notice">
          <p>
            {sharedLink.mix
              ? "This link has a shared mix."
              : "The mix in this link could not be read. The link may be incomplete."}
          </p>
          {sharedLink.mix && (
            <button type="button" onClick={onAcceptShared} className="panel-word panel-word-main">
              Load it
            </button>
          )}
          <button type="button" onClick={onDismissShared} className="panel-word">
            {sharedLink.mix ? "Not now" : "Dismiss"}
          </button>
        </section>
      )}
      {recent && (
        <div className="notice">
          <RecentChange recent={recent} onUndo={onUndo} />
        </div>
      )}
      {savingFailed && (
        <div className="notice notice-problem">
          <p role="alert">
            Not saved: this browser&apos;s storage is full or blocked. Changes last until you close
            this page.
          </p>
        </div>
      )}
    </div>
  );
}
