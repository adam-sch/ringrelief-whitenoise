import { driftRange } from "@/lib/audio/drift";

/**
 * Values in words, as the screen shows them and screen readers say them.
 */

/**
 * @param {number} value
 * @param {number} step
 * @returns {number} the nearest multiple of the step, without floating-point residue
 */
export function roundToStep(value, step) {
  return Number((Math.round(value / step) * step).toFixed(6));
}

/**
 * @param {number} percent
 * @returns {string} e.g. "50%", "52.4%"
 */
export function describePercent(percent) {
  return `${Number.isInteger(percent) ? percent : percent.toFixed(1)}%`;
}

/**
 * @param {number} volume 0–1
 * @returns {string} e.g. "52.4%"
 */
export function describeVolume(volume) {
  return describePercent(roundToStep(volume * 100, 0.1));
}

/**
 * @param {number} percent −100 (left) to 100 (right)
 * @returns {string} e.g. "Center", "20% left"
 */
export function describeBalance(percent) {
  if (percent === 0) return "Center";
  return `${describePercent(Math.abs(percent))} ${percent < 0 ? "left" : "right"}`;
}

/**
 * @param {number} semitones
 * @returns {string} e.g. "Original", "+3 semitones", "−1 semitone"
 */
export function describeShift(semitones) {
  if (semitones === 0) return "Original";
  const size = Math.abs(semitones);
  return `${semitones > 0 ? "+" : "−"}${size} semitone${size === 1 ? "" : "s"}`;
}

/**
 * @param {number} percent −100 (darkest) to 100 (brightest)
 * @returns {string} e.g. "Neutral", "40% darker"
 */
export function describeTone(percent) {
  if (percent === 0) return "Neutral";
  return `${Math.abs(percent)}% ${percent < 0 ? "darker" : "brighter"}`;
}

/**
 * @param {number} depth of the gentle drift
 * @returns {string} e.g. "−4 to +1 dB"
 */
export function describeDepth(depth) {
  const { min, max } = driftRange(depth);
  const db = (value) => Math.abs(roundToStep(value, 0.1));
  return `−${db(min)} to +${db(max)} dB`;
}

/**
 * @param {number} minutes
 * @returns {string} e.g. "Off", "45 min", "1 h 30 min"
 */
export function describeMinutes(minutes) {
  const whole = Math.round(minutes);
  if (whole <= 0) return "Off";
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  return [hours > 0 && `${hours} h`, rest > 0 && `${rest} min`].filter(Boolean).join(" ");
}

/**
 * @param {number} minutes
 * @returns {string} for small places, e.g. "45m", "1h 30m"
 */
export function shortDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours > 0 && `${hours}h`, (rest > 0 || hours === 0) && `${rest}m`]
    .filter(Boolean)
    .join(" ");
}

/**
 * @param {number} ms
 * @returns {string} e.g. "1:05:09", "4:07"
 */
export function formatRemaining(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
}

/**
 * @param {number} time a Date.now() timestamp
 * @returns {string} the time of day where the listener is, e.g. "1:32 AM"
 */
export function formatClock(time) {
  return new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
