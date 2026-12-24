"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SOUNDS } from "@/data/sounds";
import { DRIFT_SHAPE } from "@/lib/audio/constants";
import { describeHeld, DRIFT, hasFacet, MASTER, readFacet, writeFacet } from "./facets";
import { Field } from "./Field";
import { HomeBar } from "./HomeBar";
import { Instrument } from "./Instrument";
import { KeyBar } from "./KeyBar";
import { toMix } from "./mixer-storage";
import { BackBar, Beside, OneThing } from "./OneThing";
import { DriftPanel } from "./panels/DriftPanel";
import { MasterPanel } from "./panels/MasterPanel";
import { MixesPanel } from "./panels/MixesPanel";
import { Notices } from "./panels/Notices";
import { ShapePanel } from "./panels/ShapePanel";
import { SoundsPanel } from "./panels/SoundsPanel";
import { TimerPanel } from "./panels/TimerPanel";
import { partThreads } from "./part-threads";
import { encodeMixFragment } from "./share-link";
import { isStarred, withStar } from "./sound-browser";
import { StrandGradient } from "./Strand";
import { Thread } from "./Thread";
import { useCloseRequest } from "./use-close-request";
import { useDriftMotion } from "./use-drift-motion";
import { useHistory } from "./use-history";
import { useKeysInUse } from "./use-keys-in-use";
import { useMixer } from "./use-mixer";
import { useRest } from "./use-rest";
import { useSpaceKey } from "./use-space-key";

/** @typedef {import("./facets").Held} Held */
/** @typedef {import("./facets").Facet} Facet */

/**
 * The screens, of which one is shown: the mix, one sound of it, or a panel.
 *
 * @typedef {"home" | "one" | "timer" | "drift" | "mixes" | "sounds"} Place
 */

/** What the choices under the fine scale are called. */
const WAYS = /** @type {const} */ ({
  level: "Level",
  balance: "Balance",
  tone: "Tone",
  shift: "Pitch shift",
});

/**
 * One thing at a time. The home screen is the mix, hung up as threads. Touching one opens it
 * to the whole screen, where the instrument sets it; everything else has a screen of its own
 * too. The moon at the bottom plays and pauses, on all of them.
 *
 * @param {{ status?: import("react").ReactNode }} props `status` is the offline status
 */
export default function Mixer({ status }) {
  const mixer = useMixer();
  const { state, volumeCap, sleepEndsAt } = mixer;
  const history = useHistory(mixer.mixCount);
  const [wanted, setWanted] = useState(/** @type {(Held & { mixCount: number }) | null} */ (null));
  const [dragging, setDragging] = useState(/** @type {"thread" | "rail" | "tape" | null} */ (null));
  const [place, setPlace] = useState(/** @type {Place} */ ("home"));
  const [detail, setDetail] = useState(false);
  useRest(state.playing);
  useKeysInUse();
  useSpaceKey(mixer.togglePlayback);

  const activeSounds = SOUNDS.filter((sound) => state.sounds[sound.id].enabled);
  const activeIds = activeSounds.map((sound) => sound.id);
  const held = whatIsHeld();
  const heldValue = describeHeld(state, held, volumeCap);
  const heldSound = SOUNDS.find((sound) => sound.id === held.id);
  const settings = heldSound && state.sounds[heldSound.id];

  /** What was taken last, as long as it still makes sense; else the first sound. @returns {Held} */
  function whatIsHeld() {
    // Another mix may have been loaded since, without this sound.
    const isGone =
      wanted?.mixCount !== mixer.mixCount && state.sounds[wanted?.id]?.enabled === false;
    if (wanted && !isGone) {
      return hasFacet(state, wanted) ? wanted : { id: wanted.id, facet: "level" };
    }
    return { id: activeIds[0] ?? MASTER, facet: "level" };
  }

  // The threads in order, with the one that is open even if it has just been turned off.
  const order = SOUNDS.filter(({ id }) => state.sounds[id].enabled || id === held.id).map(
    ({ id }) => id,
  );
  order.push(MASTER);
  const at = order.indexOf(held.id);

  const stageRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const homeRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const oneRef = useRef(/** @type {HTMLDivElement | null} */ (null));

  // Before the browser paints, so that the threads set off in the same frame.
  const openId = place === "one" ? held.id : null;
  const threadsKey = order.join();
  // Known before that: whatever measures first already starts the threads' transitions.
  const openedId = place === "one" || place === "home" ? held.id : null;
  useLayoutEffect(() => {
    if (place !== "home") partThreads(homeRef.current, oneRef.current, openId);
  }, [place, openId, threadsKey]);

  useDriftMotion(stageRef, state.playing && state.drift, mixer.readDrift);

  // The keyboard goes along to the screen of a sound, and back to its thread.
  useEffect(() => {
    if (place !== "one") return;
    const home = homeRef.current;
    const one = oneRef.current;
    const stage = stageRef.current;
    one.querySelector("input").focus({ preventScroll: true });
    return () => {
      const { activeElement } = document;
      if (activeElement !== document.body && !stage.contains(activeElement)) return;
      const thread = home.querySelector("[data-opened] input") ?? stage;
      thread.focus({ preventScroll: true });
      thread.scrollIntoView?.({ block: "nearest" });
    };
  }, [place]);

  /** @param {string} id @param {Facet} facet */
  const take = (id, facet) => setWanted({ id, facet, mixCount: mixer.mixCount });

  /** @param {string} id */
  function open(id) {
    take(id, "level");
    setPlace("one");
  }

  function goHome() {
    setPlace("home");
    setDetail(false);
    if (heldSound && !settings.enabled) setWanted(null);
  }
  useCloseRequest(place === "one", goHome);

  /** A sound that was turned off there has nothing to go back to. */
  function closeDetail() {
    if (heldSound && !settings.enabled) goHome();
    else setDetail(false);
  }

  // Some buttons go away when they are used (Undo, Dismiss) and would take the focus with
  // them. After every render, because any of them can do that.
  const lastFocus = useRef(/** @type {HTMLElement | null} */ (null));
  useEffect(() => {
    if (document.activeElement !== document.body || lastFocus.current?.isConnected !== false)
      return;
    const stage = stageRef.current;
    const near =
      stage.querySelector("[data-open] .tape input") ?? stage.querySelector("[data-open]");
    (near ?? stage).focus({ preventScroll: true });
  });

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

  /** What the instrument needs for one part of the drift. @param {Facet} part */
  function bindDrift(part) {
    const { onChange, onStep, ...rest } = setters(DRIFT, part);
    /** Nothing would be heard of a drift that is off. @param {(value: number) => void} set */
    const turningOn = (set) => (value) => {
      if (!state.drift) mixer.setDrift(true);
      set(value);
    };
    return {
      ...rest,
      held: describeHeld(state, { id: DRIFT, facet: part }, null),
      steps: history.stepsOf(`${DRIFT}:${part}`),
      onChange: turningOn(onChange),
      onStep: turningOn(onStep),
    };
  }

  /** The handlers of a level's thread. @param {string} id */
  function bindLevel(id) {
    const { onChange, onChanged, onStep } = setters(id, "level");
    return { onChange, onChanged, onStep, onGiveUp: goHome, onDragging: setDragging };
  }

  /** @param {string} id */
  function toggleSound(id) {
    if (!state.sounds[id].enabled) take(id, "level");
    mixer.toggleSound(id);
  }

  const master = describeHeld(state, { id: MASTER, facet: "level" }, volumeCap);
  const isHome = place === "home";
  const getShareUrl = () =>
    `${window.location.origin}${window.location.pathname}${encodeMixFragment(toMix(state))}`;

  /** The way to the sound above or below. @param {"Previous" | "Next"} way @param {string} [id] */
  function beside(way, id) {
    if (id === undefined) return null;
    const thread =
      id === MASTER
        ? { id, name: master.title, level: master.value / 100, steady: true }
        : {
            id,
            name: SOUNDS.find((sound) => sound.id === id).label,
            level: state.sounds[id].volume,
            steady: state.sounds[id].steady,
          };
    return <Beside key={id} way={way} thread={thread} onOpen={() => open(id)} />;
  }

  /** @param {Facet} facet @param {string} label */
  const way = (facet, label) => (
    <button
      key={facet}
      type="button"
      aria-pressed={held.facet === facet}
      onClick={() => take(held.id, facet)}
    >
      {label}
    </button>
  );
  const isTone = heldSound?.kind === "tone";

  return (
    <div
      className="loom"
      data-dragging={dragging ?? undefined}
      data-paused={state.playing ? undefined : ""}
    >
      <StrandGradient />
      <div
        ref={stageRef}
        tabIndex={-1}
        className="stage"
        onFocus={(event) => (lastFocus.current = event.target)}
      >
        <div className="screens">
          <div
            ref={homeRef}
            className="home"
            data-away={isHome ? undefined : ""}
            // A drag that began on a thread goes on, so the thread stays in use until its end.
            inert={!isHome && dragging !== "thread"}
          >
            <HomeBar
              sounds={activeSounds.map(({ id }) => ({ id, volume: state.sounds[id].volume }))}
              mixName={mixer.mixName}
              stopsAt={state.playing ? sleepEndsAt : null}
              status={status}
              onMixes={() => setPlace("mixes")}
              onSounds={() => setPlace("sounds")}
            />
            <Field
              ids={activeIds}
              state={state}
              openedId={openedId}
              onOpen={open}
              bind={bindLevel}
              onPick={() => setPlace("sounds")}
            />
            <div className="ground">
              <Thread
                id={MASTER}
                className="master"
                steady
                label="Master volume"
                name="Master volume"
                value={master.value}
                max={master.max}
                opened={openedId === MASTER}
                onOpen={() => open(MASTER)}
                {...bindLevel(MASTER)}
              />
            </div>
          </div>

          <div
            ref={oneRef}
            className="one"
            data-open={place === "one" && !detail ? "" : undefined}
            inert={place !== "one" || detail}
          >
            <BackBar to="Mix" onBack={goHome} />
            <OneThing
              above={beside("Previous", order[at - 1])}
              below={beside("Next", order[at + 1])}
            >
              <Instrument
                region="In hand"
                held={heldValue}
                dragging={dragging}
                onDragging={setDragging}
                steps={history.stepsOf(heldValue.key)}
                {...setters(held.id, held.facet)}
              >
                <div className="ways">
                  <div className="ways-list">
                    {way("level", WAYS.level)}
                    {way("balance", WAYS.balance)}
                    {isTone && way("frequency", "Pitch")}
                    {!isTone &&
                      settings &&
                      settings.filter !== "none" &&
                      way("frequency", "Filter")}
                    {/* Only what this sound has been given; the rest is under Detail. */}
                    {(settings?.tone || held.facet === "tone") && way("tone", WAYS.tone)}
                    {(settings?.shift || held.facet === "shift") && way("shift", WAYS.shift)}
                  </div>
                  <button type="button" onClick={() => setDetail(true)}>
                    {heldSound ? "Detail" : "Maximum"}
                  </button>
                </div>
              </Instrument>
            </OneThing>
          </div>

          {heldSound ? (
            <ShapePanel
              key={heldSound.id}
              open={detail}
              onClose={closeDetail}
              sound={heldSound}
              settings={settings}
              onHold={(facet) => {
                take(heldSound.id, facet);
                closeDetail();
              }}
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
                isTone && activeSounds.length > 1
                  ? () => mixer.notchOthersAt(settings.frequency)
                  : undefined
              }
              playing={state.playing}
              starred={isStarred(heldSound, mixer.stars)}
              onStarToggle={() => {
                const starred = !isStarred(heldSound, mixer.stars);
                mixer.changeStars((stars) => withStar(stars, heldSound, starred));
              }}
              onPower={() => {
                take(held.id, held.facet); // so it stays here, with "Turn on"
                mixer.toggleSound(heldSound.id);
              }}
            />
          ) : (
            <MasterPanel
              open={detail}
              onClose={closeDetail}
              cap={volumeCap}
              volume={state.masterVolume}
              onSet={mixer.setVolumeCap}
              onRemove={mixer.removeVolumeCap}
            />
          )}

          <TimerPanel
            open={place === "timer"}
            onClose={goHome}
            dragging={dragging}
            onDragging={setDragging}
            endsAt={sleepEndsAt}
            onStart={mixer.startSleepTimer}
            onCancel={mixer.cancelSleepTimer}
          />
          <DriftPanel
            open={place === "drift"}
            onClose={goHome}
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
            bind={bindDrift}
            dragging={dragging}
            onDragging={setDragging}
          />
          <MixesPanel
            open={place === "mixes"}
            onClose={goHome}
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
            open={place === "sounds"}
            onClose={goHome}
            isOn={(id) => state.sounds[id].enabled}
            onToggle={toggleSound}
            stars={mixer.stars}
            onStarsChange={mixer.changeStars}
          />
        </div>

        <Notices
          error={mixer.error}
          onReload={mixer.reloadFailedSounds}
          onDismiss={mixer.dismissError}
          sharedLink={mixer.sharedLink}
          onAcceptShared={mixer.acceptSharedMix}
          onDismissShared={mixer.dismissSharedMix}
          recent={isHome || mixer.recent?.kind === "notched" ? mixer.recent : null}
          onUndo={mixer.undoRecent}
          savingFailed={mixer.savingFailed}
        />
      </div>

      <KeyBar
        playing={state.playing}
        onTogglePlayback={mixer.togglePlayback}
        drift={state.drift}
        sleepEndsAt={sleepEndsAt}
        home={isHome}
        onOpen={setPlace}
      />
    </div>
  );
}
