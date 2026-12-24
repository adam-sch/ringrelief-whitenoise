import { Strand } from "./Strand";

/**
 * The layout of every screen that sets one thing: something quiet above, the instrument in
 * the middle, always at the same place, and something quiet below.
 *
 * @param {{ above?: import("react").ReactNode, below?: import("react").ReactNode, children: import("react").ReactNode }} props
 */
export function OneThing({ above, below, children }) {
  return (
    <div className="one-thing">
      <div className="beside">{above}</div>
      <div className="core">{children}</div>
      <div className="beside">{below}</div>
    </div>
  );
}

/**
 * The thread above or below the one that is open: the way to that sound.
 *
 * @param {object} props
 * @param {"Previous" | "Next"} props.way
 * @param {{ id: string, name: string, level: number, steady: boolean }} props.thread level is 0–1
 * @param {() => void} props.onOpen
 */
export function Beside({ way, thread, onOpen }) {
  return (
    <button
      type="button"
      className="beside-thread"
      data-beside={thread.id}
      aria-label={`${way}: ${thread.name}`}
      onClick={onOpen}
    >
      <span className="beside-name">{thread.name}</span>
      <Strand id={thread.steady ? undefined : thread.id} level={thread.level} />
    </button>
  );
}

/**
 * The way back, at the top left of every screen but home.
 *
 * @param {object} props
 * @param {string} props.to where it goes, e.g. "Mix"
 * @param {() => void} props.onBack
 * @param {import("react").ReactNode} [props.children] at the other end of the bar
 */
export function BackBar({ to, onBack, children }) {
  return (
    <div className="bar">
      <button type="button" onClick={onBack} aria-label={to === "Back" ? "Back" : `Back to ${to}`}>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M12.500 4 6.500 10l6 6" />
        </svg>
        <span>{to}</span>
      </button>
      {children}
    </div>
  );
}
