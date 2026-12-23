import { BalanceSlider } from "./BalanceSlider";
import { FilterControl } from "./FilterControl";
import { FREQUENCY_RANGE } from "./mixer-state";
import { PitchControl } from "./PitchControl";
import { PitchFinder } from "./PitchFinder";
import { ShapeControls } from "./ShapeControls";
import { VolumeSlider } from "./VolumeSlider";

/**
 * The controls of one sound that is on. Turning sounds on happens in the sound picker;
 * this card can turn its sound off again.
 *
 * @param {object} props
 * @param {import("@/data/sounds").Sound} props.sound
 * @param {import("./mixer-state").SoundSettings} props.settings
 * @param {() => void} props.onTurnOff
 * @param {(volume: number) => void} props.onVolumeChange
 * @param {(balance: number) => void} props.onBalanceChange
 * @param {(hz: number) => void} props.onFrequencyChange
 * @param {(filter: import("@/lib/audio/sources/types").FilterType) => void} props.onFilterChange
 * @param {(width: import("@/lib/audio/sources/types").FilterWidth) => void} [props.onWidthChange]
 * @param {(tone: number) => void} [props.onToneChange]
 * @param {(shift: number) => void} [props.onShiftChange]
 * @param {() => void} [props.onNotchOthers] tone only: notch the other sounds at its pitch
 * @param {(steady: boolean) => void} [props.onSteadyChange] given while gentle drift is on
 * @param {boolean} [props.playing] whether the mixer is playing (for the pitch finder)
 */
export function SoundControl({
  sound,
  settings,
  onTurnOff,
  onVolumeChange,
  onBalanceChange,
  onFrequencyChange,
  onFilterChange,
  onWidthChange,
  onToneChange,
  onShiftChange,
  onNotchOthers,
  onSteadyChange,
  playing = false,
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
    <section aria-label={sound.label} className="card card-wide flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">{sound.label}</h3>
        <button
          type="button"
          // The next card moves up to where this one was, so the second tap of a double
          // tap would turn off that sound too. `detail` counts the taps.
          onClick={(event) => event.detail <= 1 && onTurnOff()}
          aria-label={`Turn off ${sound.label}`}
          className="min-h-11 shrink-0 rounded-md border px-3 text-sm"
        >
          Turn off
        </button>
      </div>
      <VolumeSlider label="Volume" value={settings.volume} onChange={onVolumeChange} />
      <BalanceSlider label="Balance" value={settings.balance} onChange={onBalanceChange} />
      {onSteadyChange && (
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={settings.steady}
            onChange={(event) => onSteadyChange(event.target.checked)}
            className="size-5 accent-fill"
          />
          Keep steady while the others drift
        </label>
      )}
      {sound.kind === "tone" && (
        <>
          {pitchControl("Pitch")}
          <PitchFinder
            frequency={settings.frequency}
            onFrequencyChange={onFrequencyChange}
            playing={playing}
          />
          {onNotchOthers && (
            <button
              type="button"
              onClick={onNotchOthers}
              className="min-h-11 self-start rounded-md border px-3 text-sm"
            >
              Notch other sounds at {Math.round(settings.frequency)} Hz
            </button>
          )}
        </>
      )}
      {sound.kind !== "tone" && (
        <>
          <FilterControl
            value={settings.filter}
            onChange={onFilterChange}
            width={settings.width}
            onWidthChange={onWidthChange}
          />
          {settings.filter !== "none" && pitchControl("Filter frequency")}
          <ShapeControls
            soundLabel={sound.label}
            tone={settings.tone}
            onToneChange={onToneChange}
            shift={settings.shift}
            onShiftChange={onShiftChange}
          />
        </>
      )}
    </section>
  );
}
