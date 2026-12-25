import { Logo } from "@/features/theme";
import { formatClock } from "./describe";

/**
 * The top of the page: the logo, which leads to the themes, the name, and below that when it
 * all stops, or else how far the offline copy has got. It scrolls away with the rows.
 *
 * @param {object} props
 * @param {number | null} [props.stopsAt] when the sleep timer ends, while it plays
 * @param {import("react").ReactNode} [props.status]
 * @param {() => void} [props.onThemes] absent until the mixer has loaded
 */
export function Head({ stopsAt = null, status, onThemes }) {
  return (
    <header className="head" data-place="head" data-above-rows="">
      <button
        type="button"
        className="head-logo"
        data-place="logo"
        aria-label="Themes"
        aria-haspopup="dialog"
        disabled={!onThemes}
        onClick={onThemes}
      >
        <Logo />
      </button>
      <div className="head-words">
        <h1>ringrelief</h1>
        {/* The offline copy goes on being made below the other line. */}
        <div className="head-line" hidden={stopsAt !== null}>
          {status}
        </div>
        {stopsAt !== null && <p className="head-line">Stops at {formatClock(stopsAt)}</p>}
      </div>
    </header>
  );
}
