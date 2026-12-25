import { LICENSES } from "@/data/licenses";

/**
 * Where a recording comes from. CC BY requires the author, a link to the license and a
 * note of changes; CC0 needs none, but crediting is good manners.
 *
 * @param {{ sound: import("@/data/sounds").Sound }} props nothing is shown for a sound
 *   that the app generates
 */
export function SoundCredit({ sound }) {
  if (sound.kind !== "recording") return null;
  const { title, author, url, license } = sound.credit;
  return (
    <p className="sound-credit">
      <a href={url}>“{title}”</a> by {author},{" "}
      <a href={LICENSES[license].url}>{LICENSES[license].name}</a>. Trimmed, crossfaded into a loop,
      level-matched, and re-encoded for this app.
    </p>
  );
}
