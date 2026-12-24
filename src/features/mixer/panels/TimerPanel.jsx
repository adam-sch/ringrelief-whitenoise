import { useEffect, useEffectEvent, useState } from "react";
import { describeMinutes, formatClock, formatRemaining } from "../describe";
import { Instrument } from "../Instrument";
import { OneThing } from "../OneThing";
import { SCALES } from "../scales";
import { Panel } from "./Panel";

/** Lengths offered as one tap: short enough for one line on a small phone. */
const CHOICES = [
  { minutes: 15, label: "15 min", spoken: "15 minutes" },
  { minutes: 30, label: "30 min", spoken: "30 minutes" },
  { minutes: 60, label: "1 h", spoken: "1 hour" },
  { minutes: 90, label: "90 min", spoken: "90 minutes" },
  { minutes: 480, label: "8 h", spoken: "8 hours" },
];

/** Keys and the wheel set the timer once they rest this long, not at every step on the way. */
export const SETTLE_MS = 400;

/**
 * Stops playback after a while, fading out over the last minute.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {"rail" | "tape" | "thread" | null} props.dragging
 * @param {(dragging: "rail" | "tape" | null) => void} props.onDragging
 * @param {number | null} props.endsAt Date.now() timestamp, or null when off
 * @param {(minutes: number) => void} props.onStart
 * @param {() => void} props.onCancel
 */
export function TimerPanel({ open, onClose, ...timer }) {
  return (
    <Panel open={open} title="Sleep timer" titled={false} onClose={onClose}>
      <Timer {...timer} />
    </Panel>
  );
}

/** Its own component so only this re-renders every second, and only while it is open. */
function Timer({ dragging, onDragging, endsAt, onStart, onCancel }) {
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
  const current = Math.min(SCALES.timer.max, Math.ceil(left / 60_000));

  const settle = useEffectEvent((/** @type {number} */ minutes) => {
    // Back where it was: the timer goes on as it is, rather than starting over.
    if (minutes === current) setDraft(null);
    else set(minutes);
  });
  useEffect(() => {
    if (draft === null || dragging) return;
    const timer = setTimeout(() => settle(draft), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [draft, dragging]);

  const minutes = draft ?? current;
  const title = "Sleep timer";
  return (
    <OneThing
      below={
        <p className="quiet-note">
          {endsAt !== null && (
            <>
              Stops at {formatClock(endsAt)}
              <span role="timer" aria-live="off">
                Stops in {formatRemaining(left)}
              </span>
            </>
          )}
          <span>The sound fades out over the last minute.</span>
        </p>
      }
    >
      <Instrument
        only
        held={{
          key: "timer",
          title,
          label: "Stop after",
          scale: SCALES.timer,
          max: SCALES.timer.max,
          value: minutes,
          on: true,
        }}
        dragging={dragging}
        onDragging={onDragging}
        onChange={setDraft}
        onChanged={(from, to) => (from === to ? setDraft(null) : set(to))}
        onStep={setDraft}
        aside={
          endsAt !== null && (
            <button type="button" onClick={() => set(0)}>
              Cancel timer
            </button>
          )
        }
      >
        <div role="group" aria-label="Stop after" className="ways">
          {CHOICES.map((choice) => (
            <button
              key={choice.minutes}
              type="button"
              aria-pressed={describeMinutes(minutes) === describeMinutes(choice.minutes)}
              onClick={() => set(choice.minutes)}
              aria-label={`Stop after ${choice.spoken}`}
            >
              {choice.label}
            </button>
          ))}
        </div>
      </Instrument>
    </OneThing>
  );
}
