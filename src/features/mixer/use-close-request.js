import { useEffect, useEffectEvent } from "react";

/** What is open, the last one on top, for browsers without CloseWatcher. */
const open = [];

/**
 * Calls back when the person asks to close what is open: Back on Android, Escape elsewhere.
 * With several open, only the one opened last is asked.
 *
 * @param {boolean} isOpen
 * @param {() => void} onClose
 */
export function useCloseRequest(isOpen, onClose) {
  const requestClose = useEffectEvent(() => onClose());
  useEffect(() => {
    if (!isOpen) return;
    // CloseWatcher is the browser's own "close request", and keeps such a stack itself.
    if (typeof CloseWatcher !== "undefined") {
      const watcher = new CloseWatcher();
      watcher.onclose = () => requestClose();
      return () => watcher.destroy();
    }
    const me = {};
    open.push(me);
    /** @param {KeyboardEvent} event */
    function handleKeyDown(event) {
      if (event.key !== "Escape" || event.defaultPrevented || open.at(-1) !== me) return;
      event.preventDefault(); // so the one underneath doesn't answer the same key
      requestClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      open.splice(open.indexOf(me), 1);
    };
  }, [isOpen]);
}
