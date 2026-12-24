import { clamp } from "@/lib/audio/params";

/** Where the gradient of the lit part is defined; one copy serves every thread. */
const GRADIENT_ID = "strand-lit";

/** The picture is this wide in its own units, whatever the screen, and hangs this deep. */
const WIDTH = 1000;
const DEEPEST = 18;
const SHALLOWEST = 5;

/**
 * A slack thread across the whole screen. Its bead hangs at the level, and the part up to it
 * is lit, thicker the louder it is. With gentle drift the thread rises and sinks with what is
 * really heard (`--drift`, see use-drift-motion.js).
 *
 * @param {{ level: number, id?: string, limit?: number }} props `level` and `limit` are 0–1;
 *   with an `id`, the thread follows that sound's drift
 */
export function Strand({ level, id, limit = 1 }) {
  const x = Number((level * WIDTH).toFixed(1));
  // Tight at both ends, slack in between.
  const slack = Math.sqrt(Math.sin(Math.PI * clamp(level, 0.01, 0.99)));
  const depth = Number((SHALLOWEST + (DEEPEST - SHALLOWEST) * slack).toFixed(1));
  const lit = `M-40 0Q${(x * 0.45).toFixed(1)} ${depth} ${x} ${depth}`;
  const bare = `M${x} ${depth}Q${(x + (WIDTH - x) * 0.55).toFixed(1)} ${depth} ${WIDTH + 40} 0`;
  return (
    <span
      aria-hidden="true"
      className="strand"
      style={{ "--loud": level, "--depth": `${depth}px` }}
    >
      <span className="strand-sway" data-drift={id}>
        <svg viewBox={`0 0 ${WIDTH} 30`} preserveAspectRatio="none">
          {/* As a style too: Chrome and Firefox ease from one shape to the next. */}
          <path className="strand-bare" d={bare} style={{ d: `path("${bare}")` }} />
          <path
            className="strand-lit"
            d={lit}
            stroke={`url(#${GRADIENT_ID})`}
            style={{ d: `path("${lit}")`, strokeWidth: 1.8 + 2.8 * level }}
          />
        </svg>
        {limit < 1 && <i className="strand-stop" style={{ "--at": limit }} />}
        <i className="strand-bead" />
      </span>
    </span>
  );
}

/** Render once, anywhere on the page. */
export function StrandGradient() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute">
      <linearGradient id={GRADIENT_ID} gradientUnits="userSpaceOnUse" x2={WIDTH}>
        <stop stopColor="#4c5f48" />
        <stop offset="0.6" stopColor="#8b9a80" />
      </linearGradient>
    </svg>
  );
}
