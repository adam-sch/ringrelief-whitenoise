"use client";

import { useRef, useState } from "react";
import { SOUNDS } from "@/data/sounds";
import { Constellation } from "@/features/sky/Constellation";
import { Moon } from "@/features/sky/Moon";
import { describeHeld, hasFacet, MASTER, readFacet, writeFacet } from "./facets";
import { Field } from "./Field";
import { Instrument } from "./Instrument";
import { KeyBar } from "./KeyBar";
import { toMix } from "./mixer-storage";
import { DriftPanel } from "./panels/DriftPanel";
import { MasterPanel } from "./panels/MasterPanel";
import { MixesPanel } from "./panels/MixesPanel";
import { Notices } from "./panels/Notices";
import { ShapePanel } from "./panels/ShapePanel";
import { SoundsPanel } from "./panels/SoundsPanel";
import { TimerPanel } from "./panels/TimerPanel";
import { encodeMixFragment } from "./share-link";
import { Thread } from "./Thread";
import { useHistory } from "./use-history";
import { useMixer } from "./use-mixer";
import { useRest } from "./use-rest";
import { useSpaceKey } from "./use-space-key";

/** @typedef {import("./facets").Held} Held */
/** @typedef {import("./facets").Facet} Facet */

const stopTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

/**
 * One screen that doesn't scroll. The mix is a picture of threads; one thing at a time is
 * "in hand", and the instrument below the picture sets it. Keys along the bottom open
 * panels over it: the timer, drift, saved mixes and the sounds.
 *
 * @param {{ credits?: import("react").ReactNode, status?: import("react").ReactNode }} props
 *   parts rendered on the server or elsewhere: the sound credits, the offline status
 */
export default function Mixer({ credits, status }) {
  const mixer = useMixer();
  const { state, volumeCap, sleepEndsAt } = mixer;
  const history = useHistory(mixer.mixCount);
  const [wanted, setWanted] = useState(/** @type {(Held & { mixCount: number }) | null} */ (null));
  const [dragging, setDragging] = useState(/** @type {"thread" | "rail" | "tape" | null} */ (null));
  const [panel, setPanel] = useState(/** @type {import("./KeyBar").PanelName | null} */ (null));
  useRest(state.playing);
  useSpaceKey(mixer.togglePlayback);

  // A note about the last change goes away with the next one. If that is a drag, it waits
  // for the finger to lift, or the threads would move up underneath it.
  const [note, setNote] = useState(mixer.recent);
  if (dragging === null && note !== mixer.recent) setNote(mixer.recent);

  const activeSounds = SOUNDS.filter((sound) => state.sounds[sound.id].enabled);
  const held = whatIsHeld();
  const heldValue = describeHeld(state, held, volumeCap);
  const heldSound = SOUNDS.find((sound) => sound.id === held.id);
  // A sound that is turned off stays in the picture while it is in hand, so that one tap
  // turns it on again.
  const shownIds = SOUNDS.filter(
    (sound) => state.sounds[sound.id].enabled || sound.id === held.id,
  ).map((sound) => sound.id);

  /** What was taken last, as long as it still makes sense; else the first sound. @returns {Held} */
  function whatIsHeld() {
    // Another mix may have been loaded since, without this sound.
    const isGone =
      wanted?.mixCount !== mixer.mixCount && state.sounds[wanted?.id]?.enabled === false;
    if (wanted && !isGone) {
      return hasFacet(state, wanted) ? wanted : { id: wanted.id, facet: "level" };
    }
    return { id: activeSounds[0]?.id ?? MASTER, facet: "level" };
  }

  const stageRef = useRef(/** @type {HTMLDivElement | null} */ (null));

  /** The error takes its buttons with it, so focus moves close by. @param {() => void} act */
  function closeError(act) {
    act();
    stageRef.current.focus({ preventScroll: true });
  }

  /** @param {string} id @param {Facet} facet */
  const take = (id, facet) => setWanted({ id, facet, mixCount: mixer.mixCount });

  /** @param {Held} next */
  function hold(next) {
    take(next.id, next.facet);
    if (panel === "more" && next.id !== held.id) setPanel(null);
  }

  /** @param {import("./KeyBar").PanelName | null} next closes it when it is open already */
  function togglePanel(next) {
    setPanel(next === panel ? null : next);
    // Let go of a sound that was turned off: it had to stay only while it was in view.
    if (heldSound && !state.sounds[held.id].enabled) setWanted(null);
  }

  /**
   * Everything that sets a value the same way, whichever control does it.
   *
   * @param {string} id
   * @param {Facet} facet
   */
  function setters(id, facet) {
    const key = `${id}:${facet}`;
    const set = (value) => writeFacet(mixer, id, facet, value);
    const now = () => readFacet(state, id, facet);
    return {
      onChange: set,
      onChanged(from, to) {
        if (from !== to) history.record(key, from);
      },
      onStep(value) {
        if (value === now()) return;
        history.recordPress(key, now());
        set(value);
      },
      /** Back to neutral with a button: always a step of its own. */
      onReset(value) {
        if (value === now()) return;
        history.record(key, now());
        set(value);
      },
      onUndo: () => set(history.undo(key, now())),
      onRedo: () => set(history.redo(key, now())),
    };
  }

  /** The handlers of a level's thread. @param {string} id */
  function bindLevel(id) {
    const { onChange, onChanged, onStep } = setters(id, "level");
    return { onChange, onChanged, onStep, onDragging: setDragging };
  }

  /** @param {string} id */
  function toggleSound(id) {
    if (!state.sounds[id].enabled) take(id, "level");
    mixer.toggleSound(id);
  }

  const master = describeHeld(state, { id: MASTER, facet: "level" }, volumeCap);
  const settings = heldSound && state.sounds[heldSound.id];
  const covered = panel !== null && panel !== "more";
  const getShareUrl = () =>
    `${window.location.origin}${window.location.pathname}${encodeMixFragment(toMix(state))}`;
  const closePanel = () => togglePanel(null);

  /** @param {Facet} facet @param {string} label */
  const way = (facet, label) => (
    <button
      type="button"
      aria-pressed={held.facet === facet && panel !== "more"}
      onClick={() => {
        setPanel(null);
        take(held.id, facet);
      }}
    >
      {label}
    </button>
  );
  const hasPitch = heldSound?.kind === "tone";
  const filterOff = settings?.filter === "none";

  return (
    <div
      className="loom"
      data-dragging={dragging ?? undefined}
      data-paused={state.playing ? undefined : ""}
    >
      <header className="top">
        <div className="top-words">
          <h1 data-hidden={sleepEndsAt !== null && state.playing ? "" : undefined}>ringrelief</h1>
          {sleepEndsAt !== null && state.playing && (
            <p className="top-stops">Stops at {stopTime.format(sleepEndsAt)}</p>
          )}
          {status}
        </div>
        <Constellation
          className="top-mix"
          sounds={activeSounds.map(({ id }) => ({ id, volume: state.sounds[id].volume }))}
        />
        <Moon endsAt={state.playing ? sleepEndsAt : null} />
      </header>

      <div ref={stageRef} tabIndex={-1} className="stage">
        <div className="behind" inert={covered}>
          <Notices
            error={mixer.error}
            onReload={mixer.reloadFailedSounds && (() => closeError(mixer.reloadFailedSounds))}
            onDismiss={() => closeError(mixer.dismissError)}
            sharedLink={mixer.sharedLink}
            onAcceptShared={mixer.acceptSharedMix}
            onDismissShared={mixer.dismissSharedMix}
            recent={panel === "mixes" ? null : note}
            onUndo={mixer.undoRecent}
            savingFailed={mixer.savingFailed}
          />
          <div className="picture">
            <div className="behind" inert={panel === "more"}>
              <Field
                ids={shownIds}
                state={state}
                held={held}
                onHold={hold}
                bind={bindLevel}
                readDrift={mixer.readDrift}
                onPick={() => setPanel("sounds")}
              />
            </div>
            {heldSound ? (
              <ShapePanel
                key={heldSound.id}
                open={panel === "more"}
                onClose={closePanel}
                sound={heldSound}
                settings={settings}
                held={held.facet}
                onHold={(facet) => take(heldSound.id, facet)}
                onFilterChange={(filter) => mixer.setSoundFilter(heldSound.id, filter)}
                onWidthChange={(width) => mixer.setSoundWidth(heldSound.id, width)}
                onFrequencyChange={(hz) => {
                  history.record(
                    `${heldSound.id}:frequency`,
                    readFacet(state, heldSound.id, "frequency"),
                  );
                  mixer.setSoundFrequency(heldSound.id, hz);
                  take(heldSound.id, "frequency");
                }}
                onReset={() => {
                  setters(heldSound.id, "tone").onReset(0);
                  if (settings.shift !== undefined) setters(heldSound.id, "shift").onReset(0);
                }}
                onSteadyChange={
                  state.drift ? (steady) => mixer.setSoundSteady(heldSound.id, steady) : undefined
                }
                onNotchOthers={
                  hasPitch && activeSounds.length > 1
                    ? () => mixer.notchOthersAt(settings.frequency)
                    : undefined
                }
                playing={state.playing}
              />
            ) : (
              <MasterPanel
                open={panel === "more"}
                onClose={closePanel}
                cap={volumeCap}
                volume={state.masterVolume}
                onSet={mixer.setVolumeCap}
                onRemove={mixer.removeVolumeCap}
              />
            )}
          </div>
          <Instrument
            held={heldValue}
            dragging={dragging}
            onDragging={setDragging}
            steps={history.stepsOf(heldValue.key)}
            {...setters(held.id, held.facet)}
          >
            <div className="ways">
              {way("level", "Level")}
              {way("balance", "Balance")}
              {hasPitch && way("frequency", "Pitch")}
              {heldSound && !hasPitch && !filterOff && way("frequency", "Filter")}
              <button
                type="button"
                aria-expanded={panel === "more"}
                onClick={() => setPanel(panel === "more" ? null : "more")}
              >
                More
              </button>
              {heldSound && (
                <button
                  type="button"
                  className="ways-power"
                  onClick={(event) => {
                    if (event.detail > 1) return; // a double tap would turn it on again
                    take(held.id, held.facet); // so it stays in view, with "Turn on"
                    mixer.toggleSound(heldSound.id);
                  }}
                  aria-label={`Turn ${settings.enabled ? "off" : "on"} ${heldSound.label}`}
                >
                  {settings.enabled ? "Turn off" : "Turn on"}
                </button>
              )}
            </div>
          </Instrument>
          <Thread
            className="master"
            label="Master volume"
            name="Master volume"
            value={master.value}
            max={master.max}
            held={held.id === MASTER}
            onHold={() => hold({ id: MASTER, facet: "level" })}
            {...bindLevel(MASTER)}
          />
        </div>

        <TimerPanel
          open={panel === "timer"}
          onClose={closePanel}
          endsAt={sleepEndsAt}
          onStart={mixer.startSleepTimer}
          onCancel={mixer.cancelSleepTimer}
        />
        <DriftPanel
          open={panel === "drift"}
          onClose={closePanel}
          on={state.drift}
          onToggle={mixer.setDrift}
          shape={state.driftShape}
          onShapeChange={mixer.setDriftShape}
        />
        <MixesPanel
          open={panel === "mixes"}
          onClose={closePanel}
          mixes={mixer.savedMixes}
          onSave={mixer.saveMix}
          onLoad={mixer.loadMix}
          onDelete={mixer.deleteMix}
          recent={mixer.recent}
          onUndo={mixer.undoRecent}
          onBackup={mixer.backUp}
          onRestore={mixer.restore}
          current={mixer.mixName}
          getShareUrl={getShareUrl}
        />
        <SoundsPanel
          open={panel === "sounds"}
          onClose={closePanel}
          isOn={(id) => state.sounds[id].enabled}
          onToggle={toggleSound}
          stars={mixer.stars}
          onStarsChange={mixer.changeStars}
          credits={credits}
        />
      </div>

      <KeyBar
        playing={state.playing}
        onTogglePlayback={mixer.togglePlayback}
        drift={state.drift}
        sleepEndsAt={sleepEndsAt}
        panel={panel}
        onPanel={togglePanel}
      />
    </div>
  );
}
