import { createInitialState } from "./mixer-state";
import { parseMix } from "./mixer-storage";

/** The URL fragment that carries a shared mix: `#mix=<base64url JSON>`. */
const PREFIX = "#mix=";

/**
 * Encodes a mix for a link. Only what differs from the defaults is kept, so links stay
 * short: sounds that are off are dropped, along with their settings.
 *
 * @param {import("./mixer-state").Mix} mix
 * @returns {string} the fragment, starting with `#mix=`
 */
export function encodeMixFragment(mix) {
  const defaults = createInitialState();
  const sounds = Object.fromEntries(
    Object.entries(mix.sounds)
      .filter(([, settings]) => settings.enabled)
      .map(([id, settings]) => {
        const base = defaults.sounds[id];
        const changed = Object.entries(settings).filter(([key, value]) => base?.[key] !== value);
        return [id, Object.fromEntries(changed)];
      }),
  );
  const compact = { ...mix, sounds };
  const bytes = new TextEncoder().encode(JSON.stringify(compact));
  const base64 = btoa(String.fromCharCode(...bytes));
  return PREFIX + base64.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/**
 * Reads a shared mix from a URL fragment. Anything invalid falls back to the defaults
 * (see parseMix), so a damaged or hand-edited link can't break the app.
 *
 * @param {string} hash e.g. `location.hash`
 * @returns {import("./mixer-state").Mix | null} null when the fragment holds no mix
 */
export function decodeMixFragment(hash) {
  if (!hash.startsWith(PREFIX)) {
    return null;
  }
  try {
    const base64 = hash.slice(PREFIX.length).replaceAll("-", "+").replaceAll("_", "/");
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    return parseMix(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}
