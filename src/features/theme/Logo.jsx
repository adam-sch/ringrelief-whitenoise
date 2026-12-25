import "./theme.css";

/** The app's icon, unchanged and evenly dimmed. Only for show: what it opens has the name. */
export function Logo() {
  return (
    // An SVG has nothing for next/image to optimize, and this address works offline.
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/icon.svg" alt="" width={48} height={48} className="theme-logo" />
  );
}
