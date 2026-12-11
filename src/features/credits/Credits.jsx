import { SOUNDS } from "@/data/sounds";

/** License ids used in the catalog → their human-readable names and deeds. */
const LICENSES = {
  "CC0-1.0": { name: "CC0 1.0", url: "https://creativecommons.org/publicdomain/zero/1.0/" },
  "CC-BY-3.0": { name: "CC BY 3.0", url: "https://creativecommons.org/licenses/by/3.0/" },
  "CC-BY-4.0": { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
};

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
    <section aria-labelledby="credits-heading" className="flex flex-col gap-2 text-sm">
      <h2 id="credits-heading" className="font-semibold">
        Sound credits
      </h2>
      <ul className="flex flex-col gap-1">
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
      <p>
        Recordings were trimmed, crossfaded into loops, level-matched, and re-encoded for this app.
      </p>
    </section>
  );
}
