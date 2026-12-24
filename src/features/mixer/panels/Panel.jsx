import { useEffect, useId, useRef, useState } from "react";
import { BackBar } from "../OneThing";
import { useCloseRequest } from "../use-close-request";

/** A little longer than the way out takes (`--duration-sheet`). */
const LEAVE_MS = 700;

/**
 * A screen that eases in over the one before it, with the way back at the top left. It fills
 * the nearest positioned ancestor. It is a dialog but not a modal one: the moon below it
 * stays in use.
 *
 * Its contents exist only while it is open or on its way out, so a closed panel costs
 * nothing and opens fresh.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {string} props.title
 * @param {() => void} props.onClose also called for Escape and Android's Back
 * @param {string} [props.back] where that leads
 * @param {() => void} [props.onBack] for the way back at the top alone, if it leads elsewhere
 * @param {boolean} [props.titled] false if what is inside shows the title itself
 * @param {import("react").ReactNode} [props.action] at the top right
 * @param {import("react").ReactNode} props.children
 */
export function Panel({
  open,
  title,
  onClose,
  back = "Mix",
  onBack = onClose,
  titled = true,
  action,
  children,
}) {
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
  // it came from, unless it has already moved on.
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    const panel = panelRef.current;
    (headingRef.current ?? panel).focus({ preventScroll: true });
    return () => {
      const { activeElement } = document;
      if (activeElement === document.body || panel.contains(activeElement)) {
        // The button that opened it may be gone by now; then somewhere close by.
        const target = opener?.isConnected ? opener : panel.closest(".stage");
        target?.focus?.({ preventScroll: true });
      }
    };
  }, [open]);

  useCloseRequest(open, onClose);

  return (
    <div
      ref={panelRef}
      role="dialog"
      tabIndex={-1}
      aria-label={titled ? undefined : title}
      aria-labelledby={titled ? headingId : undefined}
      aria-hidden={!open}
      inert={!open}
      data-open={open ? "" : undefined}
      className="panel"
    >
      <BackBar to={back} onBack={onBack}>
        {action}
      </BackBar>
      {titled && (
        <h2 ref={headingRef} id={headingId} tabIndex={-1} className="panel-title">
          {title}
        </h2>
      )}
      {present && <div className="panel-body">{children}</div>}
    </div>
  );
}
