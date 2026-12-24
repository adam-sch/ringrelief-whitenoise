import { useId, useState } from "react";
import { SoundCredit } from "@/features/credits/SoundCredit";
import { describeShift, describeTone } from "../describe";
import { ExactFrequency } from "./ExactFrequency";
import { FilterChoice } from "./FilterChoice";
import { Panel } from "./Panel";
import { PitchFinder } from "./PitchFinder";
import { StarButton } from "./StarButton";

/**
 * Everything about one sound that isn't its level or balance, with its star, its credit and
 * the way to turn it off. What needs a slider leads back to the instrument, with that in hand.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {import("@/data/sounds").Sound | null} props.sound
 * @param {import("../mixer-state").SoundSettings | null} props.settings
 * @param {(facet: "frequency" | "tone" | "shift") => void} props.onHold
 * @param {(filter: import("@/lib/audio/sources/types").FilterType) => void} props.onFilterChange
 * @param {(width: import("@/lib/audio/sources/types").FilterWidth) => void} props.onWidthChange
 * @param {(hz: number) => void} props.onFrequencyChange
 * @param {() => void} [props.onReset] puts the tone and the pitch shift back
 * @param {(steady: boolean) => void} [props.onSteadyChange] given while gentle drift is on
 * @param {() => void} [props.onNotchOthers] tone only: notch the other sounds at its pitch
 * @param {boolean} props.playing
 * @param {boolean} props.starred
 * @param {() => void} props.onStarToggle
 * @param {() => void} props.onPower turns it off, or on again
 */
export function ShapePanel({
  open,
  onClose,
  sound,
  settings,
  starred,
  onStarToggle,
  onPower,
  ...controls
}) {
  // Kept here, so closing the panel to look at something else doesn't lose the answers.
  const [search, setSearch] = useState(
    /** @type {import("../pitch-finder").PitchSearch | null} */ (null),
  );
  const ready = sound !== null && settings !== null;
  return (
    <Panel open={open && ready} title={sound?.label ?? ""} onClose={onClose} back="Back">
      {ready && (
        <div className="panel-scroll" key={sound.id}>
          {sound.kind === "tone" ? (
            <ToneShape settings={settings} search={search} onSearch={setSearch} {...controls} />
          ) : (
            <SoundShape settings={settings} {...controls} />
          )}
          {controls.onSteadyChange && (
            <button
              type="button"
              role="switch"
              aria-checked={settings.steady}
              onClick={() => controls.onSteadyChange(!settings.steady)}
              className="panel-switch"
            >
              <span>Keep steady while the others drift</span>
              <span aria-hidden="true" className="panel-state">
                {settings.steady ? "On" : "Off"}
              </span>
            </button>
          )}
          <div className="detail-end">
            <StarButton label={sound.label} starred={starred} onToggle={onStarToggle} />
            <button
              type="button"
              className="panel-word"
              onClick={(event) => {
                if (event.detail > 1) return; // a double tap would turn it on again
                onPower();
              }}
              aria-label={`Turn ${settings.enabled ? "off" : "on"} ${sound.label}`}
            >
              {settings.enabled ? "Turn off" : "Turn on"}
            </button>
          </div>
          <SoundCredit sound={sound} />
        </div>
      )}
    </Panel>
  );
}

/** The pure tone: its pitch, and what helps to match it to a ringing. */
function ToneShape({ settings, search, onSearch, onFrequencyChange, onNotchOthers, playing }) {
  const { frequency } = settings;
  return (
    <>
      <PitchFinder
        frequency={frequency}
        onFrequencyChange={onFrequencyChange}
        playing={playing}
        search={search}
        onSearch={onSearch}
      />
      <ExactFrequency frequency={frequency} onChange={onFrequencyChange} />
      {onNotchOthers && (
        <button type="button" onClick={onNotchOthers} className="panel-word panel-word-start">
          Notch other sounds at {Math.round(frequency)} Hz
        </button>
      )}
    </>
  );
}

/** Noise and recordings: filter, tone, and for recordings the pitch shift. */
function SoundShape({
  settings,
  onHold,
  onFilterChange,
  onWidthChange,
  onFrequencyChange,
  onReset,
}) {
  const { filter, width, frequency, tone, shift } = settings;
  const tonePercent = Math.round(tone * 100);
  const filtered = filter !== "none";
  const changed = tonePercent !== 0 || (shift ?? 0) !== 0;
  return (
    <>
      <FilterChoice
        filter={filter}
        width={width}
        frequency={frequency}
        onFilterChange={onFilterChange}
        onWidthChange={onWidthChange}
      />
      {filtered && (
        <div className="panel-arrive">
          <HoldRow
            label="Filter frequency"
            value={`${Math.round(frequency)} Hz`}
            onHold={() => onHold("frequency")}
          />
          <ExactFrequency frequency={frequency} onChange={onFrequencyChange} />
        </div>
      )}
      <HoldRow label="Tone" value={describeTone(tonePercent)} onHold={() => onHold("tone")} />
      {shift !== undefined && (
        <HoldRow
          label="Pitch shift"
          value={describeShift(shift)}
          hint="Higher also plays faster; lower plays slower."
          onHold={() => onHold("shift")}
        />
      )}
      {changed && onReset && (
        <button type="button" onClick={onReset} className="panel-word panel-word-start">
          Reset shape
        </button>
      )}
    </>
  );
}

/**
 * One value that the instrument can set.
 *
 * @param {{ label: string, value: string, hint?: string, onHold: () => void }} props
 */
function HoldRow({ label, value, hint, onHold }) {
  const id = useId();
  return (
    <>
      <button
        type="button"
        aria-describedby={hint ? id : undefined}
        onClick={onHold}
        className="panel-switch"
      >
        <span>{label}</span> <span className="hold-value">{value}</span>
      </button>
      {hint && (
        <p id={id} className="panel-note">
          {hint}
        </p>
      )}
    </>
  );
}
