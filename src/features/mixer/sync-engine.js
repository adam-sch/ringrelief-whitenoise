import { SOUNDS } from "@/data/sounds";

/** @param {import("./mixer-state").SoundSettings} settings */
const toFilter = ({ filter, frequency, width }) => ({ type: filter, frequency, width });

/**
 * @param {import("@/data/sounds").Sound} sound
 * @param {import("./mixer-state").SoundSettings} settings
 * @returns {import("@/lib/audio/engine").ChannelSpec}
 */
function toChannelSpec(sound, settings) {
  const { volume, balance, steady } = settings;
  switch (sound.kind) {
    case "tone":
      return { kind: "tone", frequency: settings.frequency, volume, balance, steady };
    case "noise":
      return {
        kind: "noise",
        color: sound.color,
        volume,
        balance,
        steady,
        filter: toFilter(settings),
        tone: settings.tone,
      };
    case "recording":
      return {
        kind: "recording",
        url: sound.url,
        volume,
        balance,
        steady,
        filter: toFilter(settings),
        tone: settings.tone,
        shift: settings.shift,
        gainDb: sound.gainDb,
      };
  }
}

/**
 * Makes the engine match the mixer state. Idempotent: it compares against what
 * the engine currently has, so it is safe to call after every state change.
 *
 * @param {ReturnType<typeof import("@/lib/audio/engine").createAudioEngine>} engine
 *   must be initialized
 * @param {import("./mixer-state").MixerState} state
 * @param {readonly import("@/data/sounds").Sound[]} [sounds]
 * @returns {Promise<void> | undefined} the pending `play()`, if playback was started
 */
export function syncEngine(engine, state, sounds = SOUNDS) {
  // Compared with what the engine was last asked for, not with whether it is audible yet:
  // starting takes a moment, and a pause during it must not be lost.
  const shouldStart = state.playing && !engine.isPlayWanted;
  if (shouldStart) {
    engine.removeFailedChannels(); // each Play tries recordings that failed to load again
  }

  // Another mix was loaded: a slow start would leave a gap between the two.
  const replaces = sounds.some(({ id }) => engine.hasChannel(id) && !state.sounds[id].enabled);

  for (const sound of sounds) {
    const settings = state.sounds[sound.id];
    const hasChannel = engine.hasChannel(sound.id);

    if (!settings.enabled) {
      if (hasChannel) engine.removeChannel(sound.id);
    } else if (!hasChannel) {
      engine.addChannel(sound.id, toChannelSpec(sound, settings), { replaces });
    } else {
      engine.setChannelVolume(sound.id, settings.volume);
      engine.setChannelBalance(sound.id, settings.balance);
      engine.setChannelSteady(sound.id, settings.steady);
      if (sound.kind === "tone") {
        engine.setChannelFrequency(sound.id, settings.frequency);
      } else {
        engine.setChannelFilter(sound.id, toFilter(settings));
        engine.setChannelTone(sound.id, settings.tone);
      }
      if (sound.kind === "recording") {
        engine.setChannelShift(sound.id, settings.shift);
      }
    }
  }

  engine.setMasterVolume(state.masterVolume);
  engine.setMasterBalance(state.masterBalance);
  engine.setDriftShape(state.driftShape);
  engine.setDrift(state.drift);

  if (shouldStart) {
    return engine.play();
  }
  if (!state.playing && engine.isPlayWanted) {
    engine.pause();
  }
}
