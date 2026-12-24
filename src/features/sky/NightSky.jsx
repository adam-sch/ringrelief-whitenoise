import { createRandom } from "./random";

/**
 * Small stars, thick at the top and thinning out further down, where most of the words
 * are, and none where a phone shows the moon. Positions are in percent, so stars stay
 * round on any screen.
 */
const STARS = (() => {
  const random = createRandom("ringrelief");
  return Array.from({ length: 84 }, () => {
    const depth = random() ** 1.7;
    const size = random() ** 4;
    return {
      x: (random() * 100).toFixed(1),
      y: (depth * 74).toFixed(1),
      r: (0.45 + size * 0.75).toFixed(2),
      opacity: ((0.32 + random() * 0.38) * (1 - depth * 0.6)).toFixed(2),
      warm: random() < 0.16,
    };
  }).filter(({ x, y }) => x < 82 || y > 11);
})();

/**
 * The night behind the mixer: stars, two bands of cloud passing in front of them, pine
 * hills under the last orange of the evening, two fireflies and, now and then, a slow
 * shooting star.
 *
 * A Server Component without any JavaScript in the browser. Only `transform` and `opacity`
 * move, so the phone shifts finished pictures instead of painting; and only while
 * `html[data-playing]` is set (sky.css).
 */
export function NightSky() {
  return (
    <div aria-hidden="true" className="sky">
      <svg className="sky-stars">
        {STARS.map(({ x, y, r, opacity, warm }) => (
          <circle
            key={`${x} ${y}`}
            cx={`${x}%`}
            cy={`${y}%`}
            r={r}
            opacity={opacity}
            className={warm ? "sky-warm" : undefined}
          />
        ))}
      </svg>
      <i className="sky-twinkle" />
      <i className="sky-twinkle" />
      <i className="sky-twinkle" />
      <i className="sky-shooting" />
      <i className="sky-clouds sky-clouds-far" />
      <i className="sky-clouds sky-clouds-near" />
      <i className="sky-afterglow" />
      <svg className="sky-pines" viewBox="0 0 60 40">
        <path d="M10 6 13 14 11.800 14 15 22 13.500 22 17 32H11V38H9V32H3L6.500 22 5 22 8.200 14 7 14ZM27 14 29.500 20 28.500 20 31.500 27 30 27 33 34H28V38H26V34H21L24 27 22.500 27 25.500 20 24.500 20ZM45 2 48.500 11 47 11 50.500 20 49 20 53 31H46V38H44V31H37L41 20 39.500 20 43 11 41.500 11Z" />
      </svg>
      <svg className="sky-hills" viewBox="0 0 400 150" preserveAspectRatio="none">
        <path d="M0 52C50 22 104 30 168 50S300 66 400 18V150H0Z" />
        <path d="M0 78C76 48 150 72 232 82S346 74 400 58V150H0Z" />
        <path d="M0 116C70 96 160 110 250 118S360 108 400 100V150H0Z" />
      </svg>
      <i className="sky-firefly" />
      <i className="sky-firefly" />
      <i className="sky-grain" />
    </div>
  );
}
