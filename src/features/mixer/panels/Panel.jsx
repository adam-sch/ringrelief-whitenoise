import { useEffect, useEffectEvent, useId, useRef, useState } from "react";

/** A little longer than the way out takes (`--duration-sheet`). */
const LEAVE_MS = 700;

/**
 * A panel that eases in over part of the mixer and out again. It fills the nearest
 * positioned ancestor. It is a dialog but not a modal one: what it doesn't cover, such as
 * the keys, stays in use.
 *
 * Its contents exist only while it is open or on its way out, so a closed panel costs
 * nothing and opens fresh.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {string} props.title
 * @param {() => void} props.onClose also called for Escape and Android's Back
 * @param {"tall" | "picture"} [props.fit] "picture" leaves the instrument in view
 * @param {import("react").ReactNode} props.children
 */
export function Panel({ open, title, onClose, fit = "tall", children }) {
  const headingId = useId();
  const panelRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const headingRef = useRef(/** @type {HTMLHeadingElement | null} */ (null));
  const [present, setPresent] = useState(open);
  // Adjusting state while rendering, not in an effect: the contents are there in the
  // same frame that the panel starts to move.
  if (open && !present) setPresent(true);

  useEffect(() => {
    if (open) return;
    const timer = setTimeout(() => setPresent(false), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [open]);

  // Focus goes to the heading, not a field, so no keyboard pops up. It goes back to where
  // it came from, unless it has already moved on (to the key that opened another panel).
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    const panel = panelRef.current;
    headingRef.current.focus({ preventScroll: true });
    return () => {
      const { activeElement } = document;
      if (activeElement === document.body || panel.contains(activeElement)) {
        // The button that opened it may be gone by now; then somewhere close by.
        const target = opener?.isConnected ? opener : panel.closest(".stage");
        target?.focus?.({ preventScroll: true });
      }
    };
  }, [open]);

  const requestClose = useEffectEvent(() => onClose());
  useEffect(() => {
    if (!open) return;
    // CloseWatcher is the browser's own "close request": Back on Android, Escape elsewhere.
    if (typeof CloseWatcher !== "undefined") {
      const watcher = new CloseWatcher();
      watcher.onclose = () => requestClose();
      return () => watcher.destroy();
    }
    /** @param {KeyboardEvent} event */
    function handleKeyDown(event) {
      if (event.key === "Escape") requestClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-labelledby={headingId}
      aria-hidden={!open}
      inert={!open}
      data-open={open ? "" : undefined}
      data-fit={fit}
      className="panel"
    >
      <div className="panel-top">
        <h2 ref={headingRef} id={headingId} tabIndex={-1}>
          {title}
        </h2>
        <button type="button" onClick={onClose} className="panel-word">
          Close
        </button>
      </div>
      {present && <div className="panel-body">{children}</div>}
    </div>
  );
}
