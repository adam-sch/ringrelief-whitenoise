import { useId, useState } from "react";
import { SOUNDS } from "@/data/sounds";
import { parseMix } from "../mixer-storage";
import { RecentChange } from "../RecentChange";
import { MAX_MIX_NAME_LENGTH, normalizeMixName } from "../saved-mixes";
import { BackupControls } from "./BackupControls";
import { Panel } from "./Panel";

/**
 * Save the current mix under a name, and load or delete saved ones.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {import("../saved-mixes").SavedMix[]} props.mixes
 * @param {(name: string) => void} props.onSave
 * @param {(name: string) => void} props.onLoad
 * @param {string | null} [props.current] the mix last loaded
 * @param {() => string} [props.getShareUrl] makes a link that opens the app with the current
 *   mix; a function, so it is only made while the panel is open
 * @param {(name: string) => void} props.onDelete
 * @param {import("../RecentChange").Recent | null} [props.recent] the last load, delete or restore
 * @param {() => void} props.onUndo
 * @param {() => string} props.onBackup see BackupControls
 * @param {(text: string) => void} props.onRestore see BackupControls
 */
export function MixesPanel({ open, onClose, ...mixes }) {
  return (
    <Panel open={open} title="Saved mixes" onClose={onClose}>
      <Mixes {...mixes} />
    </Panel>
  );
}

function Mixes({
  mixes,
  onSave,
  onLoad,
  onDelete,
  recent = null,
  onUndo,
  onBackup,
  onRestore,
  current = null,
  getShareUrl,
}) {
  const deletedAt = recent?.kind === "deleted" ? Math.min(recent.undo.index, mixes.length) : -1;
  const loaded = recent?.kind === "loaded" && recent.source === "saved" ? recent : null;
  const rows = mixes.map(({ name, mix }) => (
    <li key={name} className="mix">
      <button
        type="button"
        onClick={() => onLoad(name)}
        aria-label={`Load ${name}`}
        aria-current={name === current ? "true" : undefined}
        className="mix-load"
      >
        <span className="mix-name">
          {name}
          {name === current && <span className="mix-loaded"> · loaded</span>}
        </span>
        <Swatch mix={mix} />
      </button>
      <button
        type="button"
        onClick={() => onDelete(name)}
        aria-label={`Delete ${name}`}
        className="panel-word mix-delete"
      >
        Delete
      </button>
    </li>
  ));
  // The mixes below it stay where they are, so nobody deletes the next one by accident.
  if (deletedAt !== -1) {
    rows.splice(
      deletedAt,
      0,
      <li key="deleted" className="mix mix-gone">
        <span aria-hidden="true" className="mix-load">
          <span className="mix-name">&nbsp;</span>
          <Swatch mix={recent.undo.entry.mix} />
        </span>
        <RecentChange recent={recent} onUndo={onUndo} />
      </li>,
    );
  }

  return (
    <div className="mixes-body">
      <SaveForm mixes={mixes} onSave={onSave} />
      {mixes.length === 0 && deletedAt === -1 && <p className="panel-note">No saved mixes yet.</p>}
      {rows.length > 0 && (
        <>
          <div className="mixes-line">
            <p className="panel-note" data-idle={loaded ? "" : undefined} aria-hidden={!!loaded}>
              {mixes.length > 1 &&
                "The lock screen's previous / next buttons step through these mixes."}
            </p>
            {loaded && <RecentChange recent={loaded} onUndo={onUndo} />}
          </div>
          <ul className="mixes">{rows}</ul>
        </>
      )}
      {getShareUrl && <ShareLink getUrl={getShareUrl} />}
      <BackupControls onBackup={onBackup} onRestore={onRestore} recent={recent} onUndo={onUndo} />
    </div>
  );
}

/** @param {{ mixes: import("../saved-mixes").SavedMix[], onSave: (name: string) => void }} props */
function SaveForm({ mixes, onSave }) {
  const inputId = useId();
  const [name, setName] = useState("");
  const wanted = normalizeMixName(name);
  const willReplace = mixes.some((saved) => saved.name.toLowerCase() === wanted.toLowerCase());

  /** @param {import("react").FormEvent<HTMLFormElement>} event */
  function handleSubmit(event) {
    event.preventDefault();
    if (!wanted) return;
    onSave(name);
    setName("");
  }

  return (
    <form onSubmit={handleSubmit} className="mix-form">
      <label htmlFor={inputId} className="sr-only">
        Mix name
      </label>
      <input
        id={inputId}
        value={name}
        maxLength={MAX_MIX_NAME_LENGTH}
        placeholder="Mix name"
        autoComplete="off"
        onChange={(event) => setName(event.target.value)}
        className="panel-field"
      />
      <button type="submit" disabled={!wanted} className="panel-word panel-word-main">
        {willReplace ? "Replace" : "Save current mix"}
      </button>
    </form>
  );
}

/**
 * A mix drawn as its bars, close together. The names below say which sounds they are.
 *
 * @param {{ mix: unknown }} props as stored
 */
function Swatch({ mix }) {
  const { sounds } = parseMix(mix);
  const on = SOUNDS.filter((sound) => sounds[sound.id].enabled);
  return (
    <span aria-hidden="true" className="swatch">
      {on.map(({ id, category }) => (
        <span
          key={id}
          className="swatch-bar"
          style={{ "--at": sounds[id].volume, "--dye": `var(--dye-${category}, var(--bar))` }}
        />
      ))}
      <span className="swatch-names">{on.map(({ label }) => label).join(", ")}</span>
    </span>
  );
}

/** @param {{ getUrl: () => string }} props */
function ShareLink({ getUrl }) {
  const url = getUrl();
  const [status, setStatus] = useState(/** @type {"idle" | "copied" | "failed"} */ ("idle"));

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <div className="mix-extra">
      <button type="button" onClick={copy} className="panel-word panel-word-start">
        Copy link to current mix
      </button>
      <p aria-live="polite" className="panel-note">
        {status === "copied" && "Link copied. Open it on another device to load this mix there."}
      </p>
      {status === "failed" && (
        <label className="panel-note">
          Copy this link:
          <input
            readOnly
            value={url}
            onFocus={(event) => event.target.select()}
            className="panel-field"
          />
        </label>
      )}
    </div>
  );
}
