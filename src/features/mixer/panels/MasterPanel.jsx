import { Bar } from "../Bar";
import { describeVolume } from "../describe";
import { Panel } from "./Panel";

/**
 * What else there is to the master volume: its balance, and the most that it can be set to.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {object} props.balance what `Bar` needs
 * @param {number | null} props.cap 0–1, or null when there is none
 * @param {number} props.volume the master volume now, 0–1
 * @param {() => void} props.onSet
 * @param {() => void} props.onRemove
 */
export function MasterPanel({ open, onClose, balance, cap, volume, onSet, onRemove }) {
  return (
    <Panel open={open} title="Master volume" onClose={onClose}>
      <div data-room="sheet" className="sheet-rows">
        <Bar bind={balance} />
        <section data-row="" aria-label="Maximum volume" className="sheet-part">
          <h3>Maximum volume</h3>
          <p className="panel-figure">{cap === null ? "Off" : describeVolume(cap)}</p>
          <p className="panel-note">
            The master volume can&apos;t be set higher than this. It is kept on this device only.
          </p>
          {cap === null ? (
            <button
              type="button"
              onClick={onSet}
              disabled={volume === 0}
              className="panel-word panel-word-start"
            >
              Set {describeVolume(volume)} as maximum volume
            </button>
          ) : (
            <button type="button" onClick={onRemove} className="panel-word panel-word-start">
              Remove maximum
            </button>
          )}
        </section>
      </div>
    </Panel>
  );
}
