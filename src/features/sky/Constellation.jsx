import { useId } from "react";
import { joinStars, placeStars } from "./constellation";

/**
 * A mix as a constellation: one star per sound, larger the louder it is, with the loudest
 * in amber. The same sounds always make the same figure.
 *
 * @param {object} props
 * @param {readonly { id: string, volume: number }[]} props.sounds volume is 0–1
 * @param {string} [props.className] sets the size; the picture is square
 */
export function Constellation({ sounds, className = "" }) {
  const glowId = useId();
  const volumes = new Map(sounds.map(({ id, volume }) => [id, volume]));
  const stars = placeStars([...volumes.keys()]);
  const loudest = Math.max(...volumes.values());
  const lead = stars.find(({ id }) => volumes.get(id) === loudest);

  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={`constellation ${className}`}>
      <radialGradient id={glowId}>
        <stop stopColor="var(--ember)" stopOpacity="0.5" />
        <stop offset="1" stopColor="var(--ember)" stopOpacity="0" />
      </radialGradient>
      {joinStars(stars).map(([from, to]) => (
        <line key={`${from.id} ${to.id}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
      ))}
      {lead && <circle cx={lead.x} cy={lead.y} r="13" fill={`url(#${glowId})`} />}
      {stars.map((star) => (
        <circle
          key={star.id}
          cx={star.x}
          cy={star.y}
          style={{ r: 1.7 + volumes.get(star.id) * 2.1 }}
          className={star === lead ? "constellation-lead" : undefined}
        />
      ))}
    </svg>
  );
}
