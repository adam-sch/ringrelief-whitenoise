import { LICENSES } from "@/data/licenses";
import { SOUNDS } from "@/data/sounds";

/**
 * Credits for the recorded sounds. CC-BY requires attribution, a link to the license,
 * and a note of changes; CC0 needs none, but crediting is good manners.
 *
 * A Server Component: it only renders static catalog data, so it ships no JavaScript.
 *
 * @param {{ sounds?: readonly import("@/data/sounds").Sound[] }} props
 */
export default function Credits({ sounds = SOUNDS }) {
  const recordings = sounds.filter((sound) => sound.kind === "recording");
  if (recordings.length === 0) {
    return null;
  }

  return (
    <details className="border-t text-sm text-muted">
      <summary className="flex min-h-11 cursor-pointer items-center">
        <h2 className="font-semibold">Sound credits</h2>
      </summary>
      <ul className="flex flex-col gap-1 [&_a]:underline [&_a]:decoration-line [&_a]:underline-offset-2">
        {recordings.map(({ id, label, credit }) => {
          const license = LICENSES[credit.license];
          return (
            <li key={id}>
              {label}: <a href={credit.url}>“{credit.title}”</a> by {credit.author},{" "}
              <a href={license.url}>{license.name}</a>
            </li>
          );
        })}
      </ul>
      <p className="py-2">
        Recordings were trimmed, crossfaded into loops, level-matched, and re-encoded for this app.
      </p>
    </details>
  );
}
