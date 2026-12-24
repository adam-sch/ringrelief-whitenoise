import { useEffect, useState } from "react";

/**
 * Keeps items in a list for a moment after they left it, so they can fade out.
 *
 * @param {readonly string[]} ids the items now, in display order
 * @param {readonly string[]} order every possible item, in display order
 * @param {number} ms how long a leaving item stays
 * @returns {{ id: string, leaving: boolean }[]}
 */
export function usePresence(ids, order, ms) {
  const [shown, setShown] = useState(ids);
  const added = ids.filter((id) => !shown.includes(id));
  // Setting state while rendering makes React start over at once with the new state,
  // before anything reaches the screen: the way to derive state from a changed prop.
  if (added.length > 0) setShown([...shown, ...added]);

  const leaving = shown.filter((id) => !ids.includes(id));
  const leavingKey = leaving.join("\n");
  useEffect(() => {
    if (!leavingKey) return;
    const gone = leavingKey.split("\n");
    const timer = setTimeout(
      () => setShown((current) => current.filter((id) => !gone.includes(id))),
      ms,
    );
    return () => clearTimeout(timer);
  }, [leavingKey, ms]);

  return order
    .filter((id) => ids.includes(id) || shown.includes(id))
    .map((id) => ({ id, leaving: !ids.includes(id) }));
}
