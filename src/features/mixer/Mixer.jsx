"use client";

import { useEffect, useRef, useState } from "react";
import { SOUNDS } from "@/data/sounds";
import { Picture, useTheme } from "@/features/theme";
import { DRIFT_SHAPE } from "@/lib/audio/constants";
import { clamp } from "@/lib/audio/params";
import { Bar } from "./Bar";
import { Dial } from "./Dial";
import {
  describeHeld,
  describeTimer,
  DRIFT,
  hasFacet,
  MASTER,
  readFacet,
  TIMER,
  writeFacet,
} from "./facets";
import { Head } from "./Head";
import { KeyBar } from "./KeyBar";
import { toMix } from "./mixer-storage";
import { DetailPanel } from "./panels/DetailPanel";
import { DriftPanel } from "./panels/DriftPanel";
import { MasterPanel } from "./panels/MasterPanel";
import { MixesPanel } from "./panels/MixesPanel";
import { Notices } from "./panels/Notices";
import { SoundsPanel } from "./panels/SoundsPanel";
import { ThemesPanel } from "./panels/ThemesPanel";
import { TimerPanel } from "./panels/TimerPanel";
import { Rows } from "./Rows";
import { encodeMixFragment } from "./share-link";
import { isStarred, withStar } from "./sound-browser";
import { useCloseRequest } from "./use-close-request";
import { useDoubleTaps } from "./use-double-taps";
import { useDriftMotion } from "./use-drift-motion";
import { useHistory } from "./use-history";
import { useKeysInUse } from "./use-keys-in-use";
import { useLetGo } from "./use-let-go";
import { useMixer } from "./use-mixer";
import { useRest } from "./use-rest";
import { useSpaceKey } from "./use-space-key";
import { useTimerSetting } from "./use-timer-setting";

/** @typedef {import("./facets").Held} Held */
/** @typedef {import("./facets").Facet} Facet */

/** @typedef {"timer" | "drift" | "mixes" | "sounds" | "detail" | "themes"} Sheet */

/** What is in hand in a sheet as soon as it opens. @type {Partial<Record<Sheet, Held>>} */
const FIRST_IN_SHEET = {
  timer: { id: TIMER, facet: "timer" },
  drift: { id: DRIFT, facet: "depth" },
};

/** In these nothing can be set; a low screen has better use for the place of the scale. */
const SHEETS_WITHOUT_BARS = /** @type {Sheet[]} */ (["mixes", "sounds", "themes"]);

/** Filled bars get darker the more of them there are, so that a full screen is no lamp. */
const DUSK = { from: 1.36, by: 0.12, least: 0.34 };

/**
 * A bar that has opened in its row and is closed again: it is still known at the foot, with
 * the way back.
 *
 * @param {(Held & { closed?: boolean }) | null} held
 */
const close = (held) => held && { ...held, closed: true };

/** @param {HTMLElement} root @param {string} key @returns {HTMLElement | null} */
const rowOf = (root, key) => root.querySelector(`[data-bar="${key}"]`);

/**
 * The whole app is one screen: a bar for every sound, and at the foot what belongs to the one
 * in hand, the master volume and the keys. Everything else lies in sheets over the bars.
 *
 * A theme draws the picture behind all that and says where the fine scale is: at the foot,
 * with its needle in the middle or under the knob, or in the row of the bar.
 *
 * @param {{ status?: import("react").ReactNode }} props `status` is the offline status
 */
export default function Mixer({ status }) {
  const mixer = useMixer();
  const { state, volumeCap, sleepEndsAt } = mixer;
  const { theme, isSaved: isThemeSaved } = useTheme();
  const opensInRow = theme.scale === "row";
  const history = useHistory(mixer.mixCount);
  const [sheet, setSheet] = useState(/** @type {Sheet | null} */ (null));
  /** What was taken last among the rows, and since a sheet opened; see `close`. */
  const [taken, setTaken] = useState(/** @type {ReturnType<typeof close>} */ (null));
  const [takenInSheet, setTakenInSheet] = useState(/** @type {ReturnType<typeof close>} */ (null));
  const [dragging, setDragging] = useState(/** @type {"bar" | "tape" | null} */ (null));
  /** Whose detail it is; a sound or the master volume. */
  const [detailOf, setDetailOf] = useState(MASTER);
  /** Sounds that were turned off here and keep their row, with the way back, for a while. */
  const [turnedOff, setTurnedOff] = useState({
    mixCount: 0,
    ids: /** @type {string[]} */ ([]),
  });
  useRest(state.playing);
  useKeysInUse();
  useSpaceKey(mixer.togglePlayback);
  useDoubleTaps();
  const timer = useTimerSetting({
    shown: sheet === "timer",
    dragging: dragging !== null,
    endsAt: sleepEndsAt,
    onStart: mixer.startSleepTimer,
    onCancel: mixer.cancelSleepTimer,
  });

  const offIds = turnedOff.mixCount === mixer.mixCount ? turnedOff.ids : [];
  const activeSounds = SOUNDS.filter((sound) => state.sounds[sound.id].enabled);
  const rowIds = SOUNDS.filter(({ id }) => isShown(id)).map(({ id }) => id);

  /** @param {string} id of a sound */
  function isShown(id) {
    return state.sounds[id].enabled || offIds.includes(id);
  }

  /** What was taken, if it still makes sense: another mix may have been loaded. */
  function stillThere(/** @type {ReturnType<typeof close>} */ held) {
    if (!held) return null;
    const isSound = held.id in state.sounds;
    if (isSound && !isShown(held.id)) return null;
    if (!isSound || hasFacet(state, held)) return held;
    return { ...held, facet: /** @type {const} */ ("level") };
  }

  /**
   * What the foot is about: null if nothing was taken, or if there is nothing to take but the
   * master volume, which has a bar of its own.
   */
  function whatIsAtFoot() {
    const inSheet = sheet && stillThere(takenInSheet);
    if (inSheet) return inSheet;
    if (opensInRow) return sheet ? null : stillThere(taken);
    const [first] = activeSounds;
    return stillThere(taken) ?? (first ? { id: first.id, facet: "level" } : null);
  }
  const atFoot = whatIsAtFoot();
  const footKey = atFoot && `${atFoot.id}:${atFoot.facet}`;
  /** Where a bar opens in its row it is in hand only as long as it is open. */
  const held = opensInRow && atFoot?.closed ? null : atFoot;
  const heldKey = held && footKey;
  const heldSound = SOUNDS.find((sound) => sound.id === held?.id);

  const mixerRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const stageRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const needleRef = useRef(/** @type {(() => object | null) | null} */ (null));
  useDriftMotion(mixerRef, state.playing && state.drift, mixer.readDrift);
  // The timer's bar is the only one in its sheet: there is nothing to make room for.
  const closesItself = opensInRow && !dragging && held?.id !== TIMER;
  useLetGo(closesItself ? heldKey : null, letGo);
  useCloseRequest(opensInRow && sheet === null && held !== null, letGo);

  /** @param {string} id @param {Facet} facet */
  function take(id, facet) {
    if (sheet) setTakenInSheet({ id, facet });
    else setTaken({ id, facet });
  }

  function letGo() {
    if (sheet) setTakenInSheet(close);
    else setTaken(close);
  }

  /** @param {Sheet} next */
  function openSheet(next) {
    setSheet(next);
    // Where bars open in their rows, the timer's does so at once, as it is the only one there.
    const first = !opensInRow || next === "timer" ? FIRST_IN_SHEET[next] : undefined;
    setTakenInSheet(first ?? null);
  }

  function closeSheet() {
    // Those that are off have been passed over in the lists of sounds and mixes too.
    if (sheet === "sounds" || sheet === "mixes") setTurnedOff({ mixCount: 0, ids: [] });
    setSheet(null);
    setTakenInSheet(null);
    if (opensInRow) setTaken(close);
  }

  /** @param {string} id of a sound, or the master volume */
  function openDetail(id) {
    setDetailOf(id);
    openSheet("detail");
  }

  // Some buttons go away when they are used (Undo, Dismiss) and would take the focus with
  // them. After every render, because any of them can do that.
  const lastFocus = useRef(/** @type {HTMLElement | null} */ (null));
  useEffect(() => {
    if (document.activeElement !== document.body || lastFocus.current?.isConnected !== false)
      return;
    const root = mixerRef.current;
    const near = root.querySelector(".sheet[data-open]") ?? root.querySelector(".dial input");
    (near ?? stageRef.current).focus({ preventScroll: true });
  });

  // A sound that has just been picked may be far down.
  const wasSheet = useRef(sheet);
  useEffect(() => {
    const closed = wasSheet.current !== null && sheet === null;
    wasSheet.current = sheet;
    if (closed && taken) {
      rowOf(mixerRef.current, `${taken.id}:${taken.facet}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [sheet, taken]);

  /** For the keyboard: from a bar to its fine scale. */
  function goToScale() {
    // After the render in which it was taken.
    requestAnimationFrame(() => mixerRef.current?.querySelector(".dial input")?.focus());
  }

  /** And back. @param {import("react").KeyboardEvent<HTMLElement>} event */
  function handleFootKey(event) {
    if (event.key !== "Escape" || sheet || opensInRow) return;
    if (!event.target.matches(".dial input")) return;
    event.preventDefault();
    rowOf(mixerRef.current, heldKey)?.querySelector("input").focus();
  }

  /** A tap beside everything lets go of the bar that is open. */
  function handleStageClick(event) {
    if (!opensInRow || sheet || event.target.closest("[data-row], button, a, input")) return;
    letGo();
  }

  /**
   * Everything that sets a value the same way, whichever control does it.
   *
   * @param {string} id
   * @param {Facet} facet
   */
  function setters(id, facet) {
    if (id === TIMER) {
      return {
        onChange: timer.setDraft,
        onChanged: (from, to) => (from === to ? timer.setDraft(null) : timer.set(to)),
        onStep: timer.setDraft,
      };
    }
    const key = `${id}:${facet}`;
    const now = () => readFacet(state, id, facet);
    /** @param {number} value */
    function set(value) {
      // Nothing would be heard of a drift that is off.
      if (id === DRIFT && !state.drift) mixer.setDrift(true);
      writeFacet(mixer, id, facet, value);
    }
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

  const look = { way: theme.scale, themeId: theme.id, needleRef };

  /** What a bar and its scale need. @param {string} id @param {Facet} facet */
  function bind(id, facet) {
    const isHeld = heldKey === `${id}:${facet}`;
    const { onChange, onChanged, onStep } = setters(id, facet);
    const onTake = () => take(id, facet);
    return {
      held:
        id === TIMER ? describeTimer(timer.minutes) : describeHeld(state, { id, facet }, volumeCap),
      isHeld,
      dragging: isHeld ? dragging : null,
      look,
      onTake,
      onDragging: setDragging,
      onChange,
      onChanged,
      onStep(value) {
        if (!isHeld) onTake();
        onStep(value);
      },
      onSettle() {
        onTake();
        goToScale();
      },
    };
  }

  /** In the list of sounds. @param {string} id */
  function toggleSound(id) {
    if (!state.sounds[id].enabled && !opensInRow) {
      setTaken({ id, facet: "level" });
      setTakenInSheet(null);
    }
    mixer.toggleSound(id);
  }

  /** @param {string} id */
  function turnOff(id) {
    setTurnedOff({ mixCount: mixer.mixCount, ids: [...offIds, id] });
    closeSheet();
    setTaken(opensInRow ? null : { id, facet: "level" });
    mixer.toggleSound(id);
  }

  /** @param {string} id */
  function turnOn(id) {
    if (!sheet) setTaken({ id, facet: "level" });
    mixer.toggleSound(id);
  }

  const loudness = activeSounds.reduce((sum, { id }) => sum + state.sounds[id].volume, 0);
  const even = clamp(DUSK.from - DUSK.by * (loudness + state.masterVolume), DUSK.least, 1);
  const isRow = held && !(sheet && takenInSheet === held);
  const frame = {
    playing: state.playing,
    dragging: dragging !== null,
    sounds: activeSounds.map(({ id, category }) => ({
      id,
      category,
      level: state.sounds[id].volume,
    })),
    held: held && {
      key: heldKey,
      on: heldSound === undefined || state.sounds[heldSound.id].enabled,
      place: heldKey === `${MASTER}:level` ? "master" : isRow ? "row" : "sheet",
    },
    covered: sheet !== null,
  };

  const detailSound = SOUNDS.find((sound) => sound.id === detailOf);
  const detailSettings = detailSound && state.sounds[detailSound.id];
  const getShareUrl = () =>
    `${window.location.origin}${window.location.pathname}${encodeMixFragment(toMix(state))}`;
  /** Only one that is on its own row has more to it, or the master volume. */
  const footSound = state.sounds[atFoot?.id];
  const hasDetail = atFoot && (footSound || atFoot.id === MASTER) && sheet !== "detail";
  const actions = atFoot && atFoot.id !== TIMER ? setters(atFoot.id, atFoot.facet) : null;

  return (
    <div
      ref={mixerRef}
      className="mixer"
      data-way={theme.scale}
      data-dragging={dragging ?? undefined}
      data-paused={state.playing ? undefined : ""}
      data-covered={sheet ? "" : undefined}
      data-scale-idle={sheet && SHEETS_WITHOUT_BARS.includes(sheet) ? "" : undefined}
      style={{ "--even": even.toFixed(3) }}
      onFocus={(event) => (lastFocus.current = event.target)}
    >
      <Picture frame={frame} readDrift={mixer.readDrift} needleRef={needleRef} />
      <div ref={stageRef} tabIndex={-1} className="stage" onClick={handleStageClick}>
        <div className="scroller" data-scrolls="" inert={sheet !== null}>
          <Head
            stopsAt={state.playing ? sleepEndsAt : null}
            status={status}
            onThemes={() => openSheet("themes")}
          />
          <Rows
            ids={rowIds}
            state={state}
            bind={bind}
            onTurnOn={turnOn}
            onPick={() => openSheet("sounds")}
          />
        </div>

        {detailSound ? (
          <DetailPanel
            key={detailSound.id}
            open={sheet === "detail"}
            onClose={closeSheet}
            sound={detailSound}
            settings={detailSettings}
            bind={(facet) => bind(detailSound.id, facet)}
            onFilterChange={(filter) => mixer.setSoundFilter(detailSound.id, filter)}
            onWidthChange={(width) => mixer.setSoundWidth(detailSound.id, width)}
            onFrequencyChange={(hz) => {
              history.record(
                `${detailSound.id}:frequency`,
                readFacet(state, detailSound.id, "frequency"),
              );
              mixer.setSoundFrequency(detailSound.id, hz);
              if (!opensInRow) take(detailSound.id, "frequency");
            }}
            onReset={() => {
              setters(detailSound.id, "tone").onReset(0);
              if (detailSettings.shift !== undefined) setters(detailSound.id, "shift").onReset(0);
            }}
            onSteadyChange={
              state.drift ? (steady) => mixer.setSoundSteady(detailSound.id, steady) : undefined
            }
            onNotchOthers={
              detailSound.kind === "tone" && activeSounds.length > 1
                ? () => mixer.notchOthersAt(detailSettings.frequency)
                : undefined
            }
            playing={state.playing}
            starred={isStarred(detailSound, mixer.stars)}
            onStarToggle={() => {
              const starred = !isStarred(detailSound, mixer.stars);
              mixer.changeStars((stars) => withStar(stars, detailSound, starred));
            }}
            onPower={() => (detailSettings.enabled ? turnOff : turnOn)(detailSound.id)}
          />
        ) : (
          <MasterPanel
            open={sheet === "detail"}
            onClose={closeSheet}
            balance={bind(MASTER, "balance")}
            cap={volumeCap}
            volume={state.masterVolume}
            onSet={mixer.setVolumeCap}
            onRemove={mixer.removeVolumeCap}
          />
        )}
        <TimerPanel
          open={sheet === "timer"}
          onClose={closeSheet}
          endsAt={sleepEndsAt}
          bind={bind(TIMER, "timer")}
          onSet={timer.set}
        />
        <DriftPanel
          open={sheet === "drift"}
          onClose={closeSheet}
          on={state.drift}
          onToggle={mixer.setDrift}
          shape={state.driftShape}
          onOriginal={() => {
            for (const part of /** @type {const} */ (["depth", "seconds", "sides"])) {
              const { onChanged } = setters(DRIFT, part);
              const original = part === "seconds" ? DRIFT_SHAPE[part] : 100 * DRIFT_SHAPE[part];
              onChanged(readFacet(state, DRIFT, part), original);
            }
            mixer.setDriftShape(DRIFT_SHAPE);
          }}
          bind={(part) => bind(DRIFT, part)}
        />
        <MixesPanel
          open={sheet === "mixes"}
          onClose={closeSheet}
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
          open={sheet === "sounds"}
          onClose={closeSheet}
          isOn={(id) => state.sounds[id].enabled}
          onToggle={toggleSound}
          stars={mixer.stars}
          onStarsChange={mixer.changeStars}
        />
        <ThemesPanel open={sheet === "themes"} onClose={closeSheet} />

        <Notices
          error={mixer.error}
          onReload={mixer.reloadFailedSounds}
          onDismiss={mixer.dismissError}
          sharedLink={mixer.sharedLink}
          onAcceptShared={mixer.acceptSharedMix}
          onDismissShared={mixer.dismissSharedMix}
          // The mixes show it in its place. Over the themes it would lie on one of them.
          recent={sheet === "mixes" || sheet === "themes" ? null : mixer.recent}
          onUndo={mixer.undoRecent}
          savingFailed={sheet !== "themes" && (mixer.savingFailed || !isThemeSaved)}
        />
      </div>

      <div
        className="foot"
        data-place="foot"
        data-master-open={opensInRow && heldKey === `${MASTER}:level` ? "" : undefined}
        onKeyDown={handleFootKey}
      >
        <Dial
          bind={atFoot && bind(atFoot.id, atFoot.facet)}
          look={look}
          steps={atFoot ? history.stepsOf(footKey) : undefined}
          onUndo={actions?.onUndo}
          onRedo={actions?.onRedo}
          onReset={actions?.onReset}
          onDetail={hasDetail ? () => openDetail(atFoot.id) : undefined}
          onTurnOn={footSound && !footSound.enabled ? () => turnOn(atFoot.id) : undefined}
        />
        <div className="master" data-place="master">
          <Bar bind={bind(MASTER, "level")} />
        </div>
        <KeyBar
          playing={state.playing}
          onTogglePlayback={mixer.togglePlayback}
          drift={state.drift}
          sleepEndsAt={sleepEndsAt}
          mixName={mixer.mixName}
          open={sheet}
          onOpen={(next) => (next === sheet ? closeSheet() : openSheet(next))}
        />
      </div>
    </div>
  );
}
