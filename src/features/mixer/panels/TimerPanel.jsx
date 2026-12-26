import { useEffect, useState } from "react";
import { Bar } from "../Bar";
import { describeMinutes, formatClock, formatRemaining } from "../describe";
import { endOf, timeLeft } from "../sleep-timer";
import { watchResting } from "../use-rest";
import { Panel } from "./Panel";

/** Lengths offered as one tap: short enough for one line on a small phone. */
const CHOICES = [
  { minutes: 15, label: "15 min", spoken: "15 minutes" },
  { minutes: 30, label: "30 min", spoken: "30 minutes" },
  { minutes: 60, label: "1 h", spoken: "1 hour" },
  { minutes: 90, label: "90 min", spoken: "90 minutes" },
  { minutes: 480, label: "8 h", spoken: "8 hours" },
];

/**
 * Stops playback after a while, fading out over the last minute. While nothing plays it waits.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {import("../sleep-timer").SleepTimer | null} props.timer null when off
 * @param {object} props.bind what `Bar` needs
 * @param {(minutes: number) => void} props.onSet at once; 0 turns it off
 */
export function TimerPanel({ open, onClose, timer, bind, onSet }) {
  const { value } = bind.held;
  const endsAt = endOf(timer);
  return (
    <Panel open={open} title="Sleep timer" onClose={onClose}>
      <div role="group" aria-label="Stop after" className="quick">
        {CHOICES.map((choice) => (
          <button
            key={choice.minutes}
            type="button"
            aria-pressed={describeMinutes(value) === describeMinutes(choice.minutes)}
            onClick={() => onSet(choice.minutes)}
            aria-label={`Stop after ${choice.spoken}`}
          >
            {choice.label}
          </button>
        ))}
      </div>
      <div data-room="sheet" className="sheet-rows">
        <Bar bind={bind} />
        <div data-row="" className="sheet-part timer-end">
          <p className="panel-note">
            {endsAt !== null ? (
              <Countdown endsAt={endsAt} />
            ) : (
              timer && `Waits for Play, with ${formatRemaining(timeLeft(timer, 0))} left. `
            )}{" "}
            The sound fades out over the last minute.
          </p>
          {timer !== null && (
            <button type="button" onClick={() => onSet(0)} className="panel-word">
              Cancel timer
            </button>
          )}
        </div>
      </div>
    </Panel>
  );
}

/**
 * Its own component so only this renders every second; at rest every minute.
 *
 * @param {{ endsAt: number }} props
 */
function Countdown({ endsAt }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let interval;
    const unwatch = watchResting((isResting) => {
      clearInterval(interval);
      setNow(Date.now());
      interval = setInterval(() => setNow(Date.now()), isResting ? 60_000 : 1000);
    });
    return () => {
      unwatch();
      clearInterval(interval);
    };
  }, []);
  return (
    <>
      Stops at {formatClock(endsAt)}.{" "}
      <span role="timer" aria-live="off">
        Stops in {formatRemaining(Math.max(0, endsAt - now))}
      </span>
      .
    </>
  );
}
