"use client";

import { SOUNDS } from "@/data/sounds";
import { useEffect, useEffectEvent } from "react";
import { BalanceSlider } from "./BalanceSlider";
import { toMix } from "./mixer-storage";
import { RecentChange } from "./RecentChange";
import { SavedMixes } from "./SavedMixes";
import { encodeMixFragment } from "./share-link";
import { SleepTimer } from "./SleepTimer";
import { SoundControl } from "./SoundControl";
import { SoundsSection } from "./SoundsSection";
import { useMixer } from "./use-mixer";
import { VolumeCap } from "./VolumeCap";
import { VolumeSlider } from "./VolumeSlider";

/**
 * Layout, top to bottom: a pinned bar with Play and the master volume; the controls of
 * the sounds that are on; saved mixes; then the Sounds section (top picks per category,
 * and the sound browser with every sound).
 */
export default function Mixer() {
  const {
    state,
    error,
    stars,
    changeStars,
    savingFailed,
    togglePlayback,
    setMasterVolume,
    setMasterBalance,
    toggleSound,
    setSoundVolume,
    setSoundBalance,
    setSoundFrequency,
    setSoundFilter,
    setSoundWidth,
    setSoundTone,
    setSoundShift,
    notchOthersAt,
    sleepEndsAt,
    startSleepTimer,
    cancelSleepTimer,
    savedMixes,
    saveMix,
    loadMix,
    deleteMix,
    recent,
    undoRecent,
    backUp,
    restore,
    mixName,
    sharedLink,
    acceptSharedMix,
    dismissSharedMix,
    setDrift,
    volumeCap,
    setVolumeCap,
    removeVolumeCap,
  } = useMixer();
  const shareUrl = `${window.location.origin}${window.location.pathname}${encodeMixFragment(toMix(state))}`;

  // Space toggles playback on a desktop, unless focus is on something Space already
  // operates (a button, a slider, a text field).
  const onSpace = useEffectEvent(() => togglePlayback());
  useEffect(() => {
    /** @param {KeyboardEvent} event */
    function handleKeyDown(event) {
      if (event.code !== "Space" || event.repeat) return;
      const target = /** @type {HTMLElement} */ (event.target);
      if (target.closest?.("button, input, select, textarea, summary, a, [contenteditable]")) {
        return;
      }
      event.preventDefault();
      onSpace();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
  const activeSounds = SOUNDS.filter((sound) => state.sounds[sound.id].enabled);

  return (
    <div className="flex flex-col gap-6">
      <section
        aria-label="Playback"
        className="pinned -mx-4 flex flex-col gap-2 border-b bg-background px-4 pt-3"
      >
        <button
          type="button"
          onClick={togglePlayback}
          className="min-h-14 w-full rounded-full bg-chip-on font-semibold text-chip-on-ink"
        >
          {state.playing ? "Pause" : "Play"}
        </button>
        <VolumeSlider
          label="Master volume"
          value={Math.min(state.masterVolume, volumeCap ?? 1)}
          max={volumeCap ?? 1}
          onChange={setMasterVolume}
        />
      </section>

      {sharedLink && (
        <section aria-label="Shared mix" className="card flex flex-wrap items-center gap-3 p-3">
          <p className="min-w-0 flex-1">
            {sharedLink.mix
              ? "This link has a shared mix."
              : "The mix in this link could not be read. The link may be incomplete."}
          </p>
          {sharedLink.mix && (
            <button
              type="button"
              onClick={acceptSharedMix}
              className="min-h-11 rounded-md bg-chip-on px-3 text-sm text-chip-on-ink"
            >
              Load it
            </button>
          )}
          <button
            type="button"
            onClick={dismissSharedMix}
            className="min-h-11 rounded-md border px-3 text-sm"
          >
            {sharedLink.mix ? "Not now" : "Dismiss"}
          </button>
        </section>
      )}

      {recent?.source === "link" && <RecentChange recent={recent} onUndo={undoRecent} />}

      {savingFailed && (
        <p role="alert" className="text-danger">
          Not saved: this browser&apos;s storage is full or blocked. Changes last until you close
          this page.
        </p>
      )}

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}

      <BalanceSlider
        label="Master balance"
        value={state.masterBalance}
        onChange={setMasterBalance}
      />

      <VolumeCap
        cap={volumeCap}
        volume={state.masterVolume}
        onSet={setVolumeCap}
        onRemove={removeVolumeCap}
      />

      <SleepTimer endsAt={sleepEndsAt} onStart={startSleepTimer} onCancel={cancelSleepTimer} />

      <div className="flex flex-col gap-0.5">
        <label className="flex items-center gap-3 font-medium">
          <input
            type="checkbox"
            checked={state.drift}
            onChange={(event) => setDrift(event.target.checked)}
            aria-describedby="drift-hint"
            className="size-5 accent-fill"
          />
          Gentle drift
        </label>
        <p id="drift-hint" className="pl-8 text-sm opacity-75">
          Each sound&apos;s level wanders a little, slowly, so the mix never sounds frozen.
        </p>
      </div>

      <section aria-labelledby="on-now-heading" className="flex flex-col gap-3">
        <h2 id="on-now-heading" className="text-lg font-semibold">
          On now ({activeSounds.length})
        </h2>
        {activeSounds.length === 0 ? (
          <p className="text-muted">No sounds are on. Pick some below.</p>
        ) : (
          <p className="text-sm text-muted">
            Drag from anywhere on a slider. Move your finger away from it for finer steps.
          </p>
        )}
        {activeSounds.map((sound) => (
          <SoundControl
            key={sound.id}
            sound={sound}
            settings={state.sounds[sound.id]}
            onToggle={() => toggleSound(sound.id)}
            onVolumeChange={(volume) => setSoundVolume(sound.id, volume)}
            onBalanceChange={(balance) => setSoundBalance(sound.id, balance)}
            onFrequencyChange={(hz) => setSoundFrequency(sound.id, hz)}
            onFilterChange={(filter) => setSoundFilter(sound.id, filter)}
            onWidthChange={(width) => setSoundWidth(sound.id, width)}
            onToneChange={(tone) => setSoundTone(sound.id, tone)}
            onShiftChange={(shift) => setSoundShift(sound.id, shift)}
            playing={state.playing}
            onNotchOthers={
              sound.kind === "tone" && activeSounds.length > 1
                ? () => notchOthersAt(state.sounds[sound.id].frequency)
                : undefined
            }
          />
        ))}
      </section>

      <SavedMixes
        mixes={savedMixes}
        onSave={saveMix}
        onLoad={loadMix}
        onDelete={deleteMix}
        recent={recent}
        onUndo={undoRecent}
        onBackup={backUp}
        onRestore={restore}
        current={mixName}
        shareUrl={shareUrl}
      />

      <SoundsSection
        isOn={(id) => state.sounds[id].enabled}
        onToggle={toggleSound}
        stars={stars}
        onStarsChange={changeStars}
      />
    </div>
  );
}
