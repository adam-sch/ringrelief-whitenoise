import { useEffect, useState } from "react";

/**
 * True for a while longer than `on`, for what is still to be seen on its way out.
 *
 * @param {boolean} on
 * @param {number} ms
 */
export function useLinger(on, ms) {
  const [present, setPresent] = useState(on);
  // Adjusting state while rendering, not in an effect: it is there in the same frame.
  if (on && !present) setPresent(true);
  useEffect(() => {
    if (on) return;
    const timer = setTimeout(() => setPresent(false), ms);
    return () => clearTimeout(timer);
  }, [on, ms]);
  return on || present;
}
