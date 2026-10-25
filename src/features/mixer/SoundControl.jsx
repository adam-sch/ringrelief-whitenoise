import { PitchControl } from "./PitchControl";
import { TONE_FREQUENCY_RANGE } from "./mixer-state";
import { VolumeSlider } from "./VolumeSlider";

/**
 * One sound: an on/off toggle, plus its controls while it's on.
 *
 * @param {object} props
 * @param {import("@/data/sounds").Sound} props.sound
 * @param {import("./mixer-state").SoundSettings} props.settings
 * @param {() => void} props.onToggle
 * @param {(volume: number) => void} props.onVolumeChange
 * @param {(hz: number) => void} props.onFrequencyChange
 */
export function SoundControl({ sound, settings, onToggle, onVolumeChange, onFrequencyChange }) {
  return (
    <section aria-label={sound.label} className="flex flex-col gap-3 rounded border p-3">
      <button
        type="button"
        aria-pressed={settings.enabled}
        onClick={onToggle}
        className="self-start rounded border px-3 py-1 aria-pressed:font-semibold"
      >
        {sound.label}
      </button>

      {settings.enabled && (
        <>
          <VolumeSlider label="Volume" value={settings.volume} onChange={onVolumeChange} />
          {sound.kind === "tone" && (
            <PitchControl
              frequency={settings.frequency}
              min={TONE_FREQUENCY_RANGE.min}
              max={TONE_FREQUENCY_RANGE.max}
              onChange={onFrequencyChange}
            />
          )}
        </>
      )}
    </section>
  );
}
