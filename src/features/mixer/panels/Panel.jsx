import { useEffect, useId, useLayoutEffect, useRef } from "react";
import { useCloseRequest } from "../use-close-request";
import { useLinger } from "../use-linger";

/** A little longer than the way out takes (`--duration-sheet`). */
const LEAVE_MS = 700;

/** In a very low window (plain.css) a sheet may open out of sight, further up the page. */
const pageScrolls = () => getComputedStyle(document.documentElement).overflowY !== "hidden";

/**
 * A sheet over the rows, just above the foot. It is a dialog but not a modal one: the scale,
 * the master volume and the keys below it stay in use, and a key closes its own sheet again.
 *
 * Its contents exist only while it is open or on its way out, so a closed sheet costs
 * nothing and opens fresh.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {string} props.title
 * @param {() => void} props.onClose also called for Escape and Android's Back
 * @param {string} [props.back] where `onBack` leads
 * @param {() => void} [props.onBack] a step back inside the sheet
 * @param {boolean} [props.full] always as tall as there is room, for lists that change
 * @param {boolean} [props.hangs] its top stays where it is, however tall the foot is
 * @param {import("react").ReactNode} [props.top] stays at the top while the rest scrolls
 * @param {import("react").ReactNode} props.children
 */
export function Panel({
  open,
  title,
  onClose,
  back,
  onBack,
  full = false,
  hangs = false,
  top,
  children,
}) {
  const headingId = useId();
  const panelRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const headingRef = useRef(/** @type {HTMLHeadingElement | null} */ (null));
  const bodyRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const present = useLinger(open, LEAVE_MS);

  // Focus goes to the heading, not a field, so no keyboard pops up. It goes back to where
  // it came from, unless it has already moved on.
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    const panel = panelRef.current;
    headingRef.current.focus({ preventScroll: true });
    if (pageScrolls()) panel.scrollIntoView?.({ block: "start" });
    return () => {
      const { activeElement } = document;
      if (activeElement === document.body || panel.contains(activeElement)) {
        // What opened it may be gone by now, or out of use; then somewhere close by.
        const isThere = opener?.isConnected && !opener.closest("[inert]");
        const target = isThere ? opener : panel.closest(".stage");
        target?.focus?.({ preventScroll: !pageScrolls() });
      }
    };
  }, [open]);

  // Another title is another list, which is read from its top.
  useLayoutEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [title]);

  // The name of the app stays while there is room for it above the sheet.
  useLayoutEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const stage = panel.closest(".stage");
    const measure = () => {
      const head = stage?.querySelector(".head")?.getBoundingClientRect();
      const { top: edge, left, right } = panel.getBoundingClientRect();
      const isBeside = head && (head.left >= right || head.right <= left);
      stage?.toggleAttribute("data-head-covered", Boolean(head) && !isBeside && edge < head.bottom);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [open]);

  useCloseRequest(open, onClose);

  return (
    <div
      ref={panelRef}
      role="dialog"
      tabIndex={-1}
      aria-labelledby={headingId}
      aria-hidden={!open}
      inert={!open}
      data-open={open ? "" : undefined}
      data-full={full ? "" : undefined}
      data-hangs={hangs ? "" : undefined}
      data-place={open ? "sheet" : undefined}
      className="sheet"
    >
      <div className="sheet-head">
        {onBack && (
          <button
            type="button"
            className="sheet-back"
            aria-label={`Back to ${back}`}
            onClick={onBack}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M12.500 4 6.500 10l6 6" />
            </svg>
          </button>
        )}
        <h2 ref={headingRef} id={headingId} tabIndex={-1}>
          {title}
        </h2>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
      {present && top}
      {present && (
        <div ref={bodyRef} className="sheet-body" data-scrolls="">
          {children}
        </div>
      )}
    </div>
  );
}
