"use client";

import { SOUNDS } from "@/data/sounds";
import { SoundControl } from "./SoundControl";
import { useMixer } from "./use-mixer";
import { VolumeSlider } from "./VolumeSlider";

export default function Mixer() {
  const {
    state,
    error,
    togglePlayback,
    setMasterVolume,
    toggleSound,
    setSoundVolume,
    setSoundFrequency,
    setSoundFilter,
  } = useMixer();

  return (
    <div className="flex flex-col gap-6">
      <section aria-label="Playback" className="flex flex-col gap-3">
        <button
          type="button"
          onClick={togglePlayback}
          className="self-start rounded border px-4 py-2 font-semibold"
        >
          {state.playing ? "Pause" : "Play"}
        </button>
        <VolumeSlider label="Master volume" value={state.masterVolume} onChange={setMasterVolume} />
        {error && (
          <p role="alert" className="text-red-600">
            {error}
          </p>
        )}
      </section>

      <div className="flex flex-col gap-4">
        {SOUNDS.map((sound) => (
          <SoundControl
            key={sound.id}
            sound={sound}
            settings={state.sounds[sound.id]}
            onToggle={() => toggleSound(sound.id)}
            onVolumeChange={(volume) => setSoundVolume(sound.id, volume)}
            onFrequencyChange={(hz) => setSoundFrequency(sound.id, hz)}
            onFilterChange={(filter) => setSoundFilter(sound.id, filter)}
          />
        ))}
      </div>
    </div>
  );
}
