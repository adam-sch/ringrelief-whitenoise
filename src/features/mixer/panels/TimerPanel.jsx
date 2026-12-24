import { useEffect, useEffectEvent, useId, useState } from "react";
import { describeMinutes, formatClock, formatRemaining } from "../describe";
import { Slider } from "../Slider";
import { Panel } from "./Panel";

/** Lengths offered as one tap: short enough for one line on a small phone. */
const CHOICES = [
  { minutes: 15, label: "15 min", spoken: "15 minutes" },
  { minutes: 30, label: "30 min", spoken: "30 minutes" },
  { minutes: 60, label: "1 h", spoken: "1 hour" },
  { minutes: 90, label: "90 min", spoken: "90 minutes" },
  { minutes: 480, label: "8 h", spoken: "8 hours" },
];

/** The slider's range and step, in minutes. All the way down is off. */
export const LONGEST_MINUTES = 720;
const STEP_MINUTES = 5;

/** A drag sets the timer once it rests this long, not at every step on the way. */
export const SETTLE_MS = 400;

/**
 * Stops playback after a while, fading out over the last minute.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {number | null} props.endsAt Date.now() timestamp, or null when off
 * @param {(minutes: number) => void} props.onStart
 * @param {() => void} props.onCancel
 */
export function TimerPanel({ open, onClose, ...timer }) {
  return (
    <Panel open={open} title="Sleep timer" onClose={onClose}>
      <Timer {...timer} />
    </Panel>
  );
}

/** Its own component so only this re-renders every second, and only while it is open. */
function Timer({ endsAt, onStart, onCancel }) {
  const sliderId = useId();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  /** Minutes on the slider that are not the timer's yet. */
  const [draft, setDraft] = useState(/** @type {number | null} */ (null));

  /** @param {number} minutes */
  function set(minutes) {
    if (minutes > 0) onStart(minutes);
    else onCancel();
    setNow(Date.now());
    setDraft(null);
  }
  const left = endsAt === null ? 0 : Math.max(0, endsAt - now);
  const current = Math.min(LONGEST_MINUTES, Math.ceil(left / 60_000));

  const settle = useEffectEvent((/** @type {number} */ minutes) => {
    // Back where it was: the timer goes on as it is, rather than starting over.
    if (minutes === current) setDraft(null);
    else set(minutes);
  });
  useEffect(() => {
    if (draft === null) return;
    const timer = setTimeout(() => settle(draft), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [draft]);

  const minutes = draft ?? current;

  return (
    <>
      <p aria-hidden="true" className="panel-figure">
        {describeMinutes(minutes)}
      </p>
      <NightArc at={minutes / LONGEST_MINUTES} />
      <label htmlFor={sliderId} className="sr-only">
        Stop after
      </label>
      <Slider
        id={sliderId}
        min={0}
        max={LONGEST_MINUTES}
        step={STEP_MINUTES}
        tick={STEP_MINUTES}
        value={minutes}
        valueText={describeMinutes(minutes)}
        onChange={setDraft}
      />
      <div role="group" aria-label="Stop after" className="panel-words">
        {CHOICES.map((choice) => (
          <button
            key={choice.minutes}
            type="button"
            aria-pressed={minutes === choice.minutes}
            onClick={() => set(choice.minutes)}
            aria-label={`Stop after ${choice.spoken}`}
            className="panel-word"
          >
            {choice.label}
          </button>
        ))}
      </div>
      {endsAt !== null && (
        <div className="panel-row panel-arrive">
          <p>
            Stops at {formatClock(endsAt)}
            <span role="timer" aria-live="off" className="panel-note">
              Stops in {formatRemaining(left)}
            </span>
          </p>
          <button type="button" onClick={() => set(0)} className="panel-word">
            Cancel timer
          </button>
        </div>
      )}
      <p className="panel-note">The sound fades out over the last minute.</p>
    </>
  );
}

/** The arc's drawing: `inset` is where the slider's rail starts, `bottom` the horizon. */
const ARC = { width: 400, height: 96, inset: 14, top: 18, bottom: 84 };

/**
 * The moon's way across the night. It stands above the slider's handle, and sinks to the
 * horizon as the time runs out.
 *
 * @param {{ at: number }} props 0–1
 */
function NightArc({ at }) {
  // Half a sine wave from horizon to horizon.
  const lift = (/** @type {number} */ x) =>
    ARC.bottom - Math.sin(x * Math.PI) * (ARC.bottom - ARC.top);
  const points = Array.from({ length: 41 }, (_, i) => {
    const x = i / 40;
    return `${(ARC.inset + x * (ARC.width - 2 * ARC.inset)).toFixed(1)},${lift(x).toFixed(1)}`;
  });
  return (
    <div
      aria-hidden="true"
      className="night-arc"
      data-off={at === 0 ? "" : undefined}
      style={{ "--at": at, "--lift": `${lift(at)}px` }}
    >
      <svg viewBox={`0 0 ${ARC.width} ${ARC.height}`} preserveAspectRatio="none">
        <polyline points={points.join(" ")} />
        <polyline points={points.join(" ")} className="night-arc-ahead" />
      </svg>
      <div className="night-arc-moon">
        <svg viewBox="0 0 24 24">
          <path d="M20.5 15.2A9.5 9.5 0 1 1 11 2.6a7.6 7.6 0 0 0 9.500 12.600z" />
        </svg>
      </div>
    </div>
  );
}
