"use client";

import { CATEGORIES, SOUNDS } from "@/data/sounds";
import { BalanceSlider } from "./BalanceSlider";
import { SoundControl } from "./SoundControl";
import { useMixer } from "./use-mixer";
import { VolumeSlider } from "./VolumeSlider";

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
        <BalanceSlider
          label="Master balance"
          value={state.masterBalance}
          onChange={setMasterBalance}
        />
        {error && (
          <p role="alert" className="text-red-600">
            {error}
          </p>
        )}
      </section>

      {CATEGORIES.map((category) => (
        <section
          key={category.id}
          aria-labelledby={`category-${category.id}`}
          className="flex flex-col gap-4"
        >
          <h2 id={`category-${category.id}`} className="text-lg font-semibold">
            {category.label}
          </h2>
          {SOUNDS.filter((sound) => sound.category === category.id).map((sound) => (
            <SoundControl
              key={sound.id}
              sound={sound}
              settings={state.sounds[sound.id]}
              onToggle={() => toggleSound(sound.id)}
              onVolumeChange={(volume) => setSoundVolume(sound.id, volume)}
              onBalanceChange={(balance) => setSoundBalance(sound.id, balance)}
              onFrequencyChange={(hz) => setSoundFrequency(sound.id, hz)}
              onFilterChange={(filter) => setSoundFilter(sound.id, filter)}
            />
          ))}
        </section>
      ))}
    </div>
  );
}
