/**
 * The ringrelief logo: a crescent moon rising slowly over sage hills, in a round badge
 * with a linen sky. The rise is a 14 s CSS animation (`.moon-rise` in globals.css),
 * switched off for people who ask for reduced motion.
 *
 * @param {{ size?: number, title?: string }} props without a title the logo is
 *   decorative and hidden from screen readers
 */
export function MoonLogo({ size = 40, title }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}
    >
      <defs>
        <mask id="moon-logo-crescent">
          <rect width="120" height="120" fill="white" />
          <circle cx="74" cy="34" r="26" fill="black" />
        </mask>
        <clipPath id="moon-logo-badge">
          <circle cx="60" cy="60" r="54" />
        </clipPath>
      </defs>
      <g clipPath="url(#moon-logo-badge)">
        <circle cx="60" cy="60" r="54" fill="#e7e0d1" />
        <g className="moon-rise">
          <circle cx="60" cy="50" r="28" fill="#e3a857" mask="url(#moon-logo-crescent)" />
        </g>
        <path d="M0 92 C 30 74, 52 80, 72 90 S 110 84, 120 80 L120 120 L0 120 Z" fill="#b9c6af" />
        <path
          d="M0 104 C 26 92, 60 96, 84 104 S 112 100, 120 98 L120 120 L0 120 Z"
          fill="#8fa58c"
        />
      </g>
    </svg>
  );
}
