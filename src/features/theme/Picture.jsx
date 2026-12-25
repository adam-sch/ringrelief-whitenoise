import { Component, useEffect, useEffectEvent, useRef } from "react";
import { startSceneDriver } from "./scene-driver";
import "./theme.css";
import { useTheme } from "./use-theme";

/**
 * The picture is only for show, and the mixer around it holds the sound: an error here must
 * not take the mixer down with it. It leaves the plain page color.
 */
class PictureBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function SceneCanvas({ frame, readDrift, needleRef }) {
  const { theme } = useTheme();
  const canvasRef = useRef(/** @type {HTMLCanvasElement | null} */ (null));
  const driverRef = useRef(/** @type {ReturnType<typeof startSceneDriver> | null} */ (null));
  // Effect events, so that the driver always asks the functions of the latest render.
  const askDrift = useEffectEvent(() => readDrift?.() ?? {});
  const askNeedle = useEffectEvent(() => needleRef?.current?.() ?? null);

  useEffect(() => {
    const driver = startSceneDriver(canvasRef.current, {
      readDrift: () => askDrift(),
      readNeedle: () => askNeedle(),
    });
    driverRef.current = driver;
    return () => driver.stop();
  }, []);

  // After every render: the driver ignores what hasn't changed.
  useEffect(() => driverRef.current.update(theme, frame));

  return <canvas ref={canvasRef} className="theme-picture" aria-hidden="true" />;
}

/**
 * The scenery behind everything, drawn by the theme's scene.
 *
 * @param {object} props
 * @param {import("./scene-driver").PictureInput} props.frame what the mixer shows now
 * @param {() => Record<string, number>} [props.readDrift] each sound's gain from drift
 * @param {import("react").RefObject<(() => { x: number, from: number, to: number, fillFrom: number, fillTo: number } | null) | null>} [props.needleRef]
 *   where the fine scale and its needle are now, in viewport pixels
 */
export function Picture(props) {
  return (
    <PictureBoundary>
      <SceneCanvas {...props} />
    </PictureBoundary>
  );
}
