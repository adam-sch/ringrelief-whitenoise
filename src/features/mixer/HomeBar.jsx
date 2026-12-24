import { Constellation } from "@/features/sky/Constellation";

const stopTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

/**
 * The top of the home screen: the saved mixes, the name (or when it all stops), the sounds.
 *
 * @param {object} props
 * @param {{ id: string, volume: number }[]} props.sounds the mix now, drawn as its constellation
 * @param {string | null} props.mixName of the saved mix that is loaded
 * @param {number | null} props.stopsAt when the sleep timer ends, while it plays
 * @param {import("react").ReactNode} props.status
 * @param {() => void} props.onMixes
 * @param {() => void} props.onSounds
 */
export function HomeBar({ sounds, mixName, stopsAt, status, onMixes, onSounds }) {
  return (
    <header className="bar home-bar">
      <button
        type="button"
        onClick={onMixes}
        aria-label={mixName ? `Mixes, ${mixName} is loaded` : "Mixes"}
      >
        <Constellation className="home-mix" sounds={sounds} />
        <span className="home-mix-name">{mixName ?? "Mixes"}</span>
      </button>
      <div className="home-words">
        <h1 data-hidden={stopsAt !== null ? "" : undefined}>ringrelief</h1>
        {stopsAt !== null && <p className="home-stops">Stops at {stopTime.format(stopsAt)}</p>}
        {status}
      </div>
      <button type="button" onClick={onSounds}>
        <span>Sounds</span>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M10 3.500v13M3.500 10h13" />
        </svg>
      </button>
    </header>
  );
}
