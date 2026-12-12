"use client";

import { CATEGORIES, SOUNDS } from "@/data/sounds";
import { useEffect, useEffectEvent } from "react";
import { BalanceSlider } from "./BalanceSlider";
import { toMix } from "./mixer-storage";
import { SavedMixes } from "./SavedMixes";
import { encodeMixFragment } from "./share-link";
import { SleepTimer } from "./SleepTimer";
import { SoundControl } from "./SoundControl";
import { useMixer } from "./use-mixer";
import { VolumeSlider } from "./VolumeSlider";

/**
 * Layout, top to bottom: a pinned bar with Play and the master volume; the controls of
 * the sounds that are on; then every sound as a compact on/off button, by category.
 */
export default function Mixer() {
  const {
    state,
    error,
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
    mixName,
    sharedMix,
    acceptSharedMix,
    dismissSharedMix,
    setDrift,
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
        className="sticky top-0 z-10 -mx-4 flex items-end gap-4 border-b bg-background/95 px-4 py-3 backdrop-blur"
      >
        <button
          type="button"
          onClick={togglePlayback}
          className="h-11 w-24 shrink-0 rounded-full bg-accent font-semibold text-white"
        >
          {state.playing ? "Pause" : "Play"}
        </button>
        <div className="min-w-0 flex-1">
          <VolumeSlider
            label="Master volume"
            value={state.masterVolume}
            onChange={setMasterVolume}
          />
        </div>
      </section>

      {sharedMix && (
        <section
          aria-label="Shared mix"
          className="flex flex-wrap items-center gap-3 rounded-lg border border-accent p-3"
        >
          <p className="min-w-0 flex-1">This link has a shared mix.</p>
          <button
            type="button"
            onClick={acceptSharedMix}
            className="rounded-md bg-accent px-3 py-1.5 text-sm text-white"
          >
            Load it
          </button>
          <button
            type="button"
            onClick={dismissSharedMix}
            className="rounded-md border px-3 py-1.5 text-sm"
          >
            Not now
          </button>
        </section>
      )}

      {error && (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      )}

      <BalanceSlider
        label="Master balance"
        value={state.masterBalance}
        onChange={setMasterBalance}
      />

      <SleepTimer endsAt={sleepEndsAt} onStart={startSleepTimer} onCancel={cancelSleepTimer} />

      <div className="flex flex-col gap-0.5">
        <label className="flex items-center gap-3 font-medium">
          <input
            type="checkbox"
            checked={state.drift}
            onChange={(event) => setDrift(event.target.checked)}
            aria-describedby="drift-hint"
            className="size-5 accent-accent"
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
        {activeSounds.length === 0 && (
          <p className="opacity-75">No sounds are on. Pick some below.</p>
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
        current={mixName}
        shareUrl={shareUrl}
      />

      <section aria-labelledby="sounds-heading" className="flex flex-col gap-4">
        <h2 id="sounds-heading" className="text-lg font-semibold">
          Sounds
        </h2>
        {CATEGORIES.map((category) => (
          <div
            key={category.id}
            role="group"
            aria-labelledby={`category-${category.id}`}
            className="flex flex-col gap-2"
          >
            <h3 id={`category-${category.id}`} className="font-medium">
              {category.label}
            </h3>
            <div className="flex flex-wrap gap-2">
              {SOUNDS.filter((sound) => sound.category === category.id).map((sound) => (
                <button
                  key={sound.id}
                  type="button"
                  aria-pressed={state.sounds[sound.id].enabled}
                  onClick={() => toggleSound(sound.id)}
                  className="rounded-full border px-3 py-1.5 text-left text-sm aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-white"
                >
                  {sound.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
