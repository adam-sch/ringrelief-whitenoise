import { BalanceSlider } from "./BalanceSlider";
import { FilterControl } from "./FilterControl";
import { FREQUENCY_RANGE } from "./mixer-state";
import { PitchControl } from "./PitchControl";
import { VolumeSlider } from "./VolumeSlider";

/**
 * One sound: an on/off toggle, plus its controls while it's on.
 *
 * @param {object} props
 * @param {import("@/data/sounds").Sound} props.sound
 * @param {import("./mixer-state").SoundSettings} props.settings
 * @param {() => void} props.onToggle
 * @param {(volume: number) => void} props.onVolumeChange
 * @param {(balance: number) => void} props.onBalanceChange
 * @param {(hz: number) => void} props.onFrequencyChange
 * @param {(filter: import("@/lib/audio/sources/types").FilterType) => void} props.onFilterChange
 */
export function SoundControl({
  sound,
  settings,
  onToggle,
  onVolumeChange,
  onBalanceChange,
  onFrequencyChange,
  onFilterChange,
}) {
  const pitchControl = (label) => (
    <PitchControl
      label={label}
      frequency={settings.frequency}
      min={FREQUENCY_RANGE.min}
      max={FREQUENCY_RANGE.max}
      onChange={onFrequencyChange}
    />
  );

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
          <BalanceSlider label="Balance" value={settings.balance} onChange={onBalanceChange} />
          {sound.kind === "tone" && pitchControl("Pitch")}
          {sound.kind === "noise" && (
            <>
              <FilterControl value={settings.filter} onChange={onFilterChange} />
              {settings.filter !== "none" && pitchControl("Filter frequency")}
            </>
          )}
        </>
      )}
    </section>
  );
}
