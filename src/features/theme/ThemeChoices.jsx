import { useEffect, useRef } from "react";
import { drawSample, SAMPLE } from "./sample";
import "./theme.css";
import { useTheme } from "./use-theme";

/** Between two samples, ms, so that the sheet opens smoothly while they are drawn. */
const SAMPLE_GAP_MS = 120;

function Sample({ theme, delay }) {
  const canvasRef = useRef(/** @type {HTMLCanvasElement | null} */ (null));
  useEffect(() => {
    const timer = setTimeout(() => drawSample(canvasRef.current, theme), delay);
    return () => clearTimeout(timer);
  }, [theme, delay]);
  return <canvas ref={canvasRef} {...SAMPLE} aria-hidden="true" />;
}

/**
 * One button per theme. Buttons rather than radios: with radios every press of an arrow key
 * would change the whole picture.
 */
export function ThemeChoices() {
  const { theme: current, themes, choose } = useTheme();
  const chosenRef = useRef(/** @type {HTMLButtonElement | null} */ (null));
  // On a low screen the one that is chosen may be further down in the sheet. Where the page
  // itself scrolls (plain.css), the heading comes first.
  useEffect(() => {
    if (getComputedStyle(document.documentElement).overflowY !== "hidden") return;
    chosenRef.current.scrollIntoView?.({ block: "nearest" });
  }, []);
  return themes.map((theme, index) => (
    <button
      key={theme.id}
      ref={theme.id === current.id ? chosenRef : undefined}
      type="button"
      className="theme-choice"
      aria-pressed={theme.id === current.id}
      onClick={() => choose(theme.id)}
    >
      <Sample theme={theme} delay={(index + 1) * SAMPLE_GAP_MS} />
      <span>
        <span className="theme-choice-name">{theme.name}</span>
        <span className="theme-choice-line">{theme.line}</span>
      </span>
    </button>
  ));
}
