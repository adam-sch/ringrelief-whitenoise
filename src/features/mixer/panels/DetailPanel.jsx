import { useId, useState } from "react";
import { SoundCredit } from "@/features/credits/SoundCredit";
import { Bar } from "../Bar";
import { isPitchSearchDone } from "../pitch-finder";
import { ExactFrequency } from "./ExactFrequency";
import { FilterChoice } from "./FilterChoice";
import { Panel } from "./Panel";
import { PitchFinder } from "./PitchFinder";
import { StarButton } from "./StarButton";

/**
 * Everything about one sound that isn't its level: balance, filter, tone and pitch shift, or
 * for the pure tone what helps to match it to a ringing; then its star, the way to turn it
 * off, and its credit.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {import("@/data/sounds").Sound} props.sound
 * @param {import("../mixer-state").SoundSettings} props.settings
 * @param {(facet: import("../facets").Facet) => object} props.bind what `Bar` needs
 * @param {(filter: import("@/lib/audio/sources/types").FilterType) => void} props.onFilterChange
 * @param {(width: import("@/lib/audio/sources/types").FilterWidth) => void} props.onWidthChange
 * @param {(hz: number) => void} props.onFrequencyChange
 * @param {() => void} props.onReset puts the tone and the pitch shift back
 * @param {(steady: boolean) => void} [props.onSteadyChange] given while gentle drift is on
 * @param {() => void} [props.onNotchOthers] tone only: notch the other sounds at its pitch
 * @param {boolean} props.playing
 * @param {boolean} props.starred
 * @param {() => void} props.onStarToggle
 * @param {() => void} props.onPower turns it off, or on again
 */
export function DetailPanel({ open, onClose, sound, settings, ...rest }) {
  // Kept here, so closing the sheet to look at something else doesn't lose the answers.
  const [search, setSearch] = useState(
    /** @type {import("../pitch-finder").PitchSearch | null} */ (null),
  );
  return (
    <Panel open={open} title={sound.label} onClose={onClose}>
      <Detail sound={sound} settings={settings} search={search} onSearch={setSearch} {...rest} />
    </Panel>
  );
}

function Detail({
  sound,
  settings,
  search,
  onSearch,
  bind,
  playing,
  starred,
  onFilterChange,
  onWidthChange,
  onFrequencyChange,
  onReset,
  onSteadyChange,
  onNotchOthers,
  onStarToggle,
  onPower,
}) {
  const { frequency, steady, enabled } = settings;
  const isTone = sound.kind === "tone";
  const finder = isTone && (
    <div data-row="" className="sheet-part">
      <PitchFinder
        frequency={frequency}
        onFrequencyChange={onFrequencyChange}
        playing={playing}
        search={search}
        onSearch={onSearch}
      />
    </div>
  );
  // While it asks, there is nothing else to look at.
  if (search !== null && !isPitchSearchDone(search)) return finder;

  return (
    <div data-room="sheet" className="sheet-rows">
      <Bar bind={bind("balance")} />
      {isTone ? (
        <>
          {finder}
          <div data-row="" className="sheet-part">
            <ExactFrequency frequency={frequency} onChange={onFrequencyChange} />
            {onNotchOthers && (
              <button type="button" onClick={onNotchOthers} className="panel-word panel-word-start">
                Notch other sounds at {Math.round(frequency)} Hz
              </button>
            )}
          </div>
        </>
      ) : (
        <Shape
          settings={settings}
          bind={bind}
          onFilterChange={onFilterChange}
          onWidthChange={onWidthChange}
          onFrequencyChange={onFrequencyChange}
          onReset={onReset}
        />
      )}
      <div data-row="" className="sheet-part">
        {onSteadyChange && (
          <button
            type="button"
            role="switch"
            aria-checked={steady}
            onClick={() => onSteadyChange(!steady)}
            className="panel-switch"
          >
            <span>Keep steady while the others drift</span>
            <span aria-hidden="true" className="panel-state">
              {steady ? "On" : "Off"}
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
            aria-label={`Turn ${enabled ? "off" : "on"} ${sound.label}`}
          >
            {enabled ? "Turn off" : "Turn on"}
          </button>
        </div>
        <SoundCredit sound={sound} />
      </div>
    </div>
  );
}

/** Noise and recordings: filter, tone, and for recordings the pitch shift. */
function Shape({ settings, bind, onFilterChange, onWidthChange, onFrequencyChange, onReset }) {
  const { filter, width, frequency, tone, shift } = settings;
  const hintId = useId();
  const changed = tone !== 0 || (shift ?? 0) !== 0;
  return (
    <>
      <div data-row="" className="sheet-part">
        <FilterChoice
          filter={filter}
          width={width}
          frequency={frequency}
          onFilterChange={onFilterChange}
          onWidthChange={onWidthChange}
        />
      </div>
      {filter !== "none" && (
        <>
          <Bar bind={bind("frequency")} />
          <div data-row="" className="sheet-part panel-arrive">
            <ExactFrequency frequency={frequency} onChange={onFrequencyChange} />
          </div>
        </>
      )}
      <Bar bind={bind("tone")} />
      {shift !== undefined && <Bar bind={bind("shift")} describedBy={hintId} />}
      <div data-row="" className="sheet-part">
        {shift !== undefined && (
          <p id={hintId} className="panel-note">
            Higher also plays faster; lower plays slower.
          </p>
        )}
        {changed && (
          <button type="button" onClick={onReset} className="panel-word panel-word-start">
            Reset shape
          </button>
        )}
      </div>
    </>
  );
}
