import "@/themes/styles.css";
import { themeScript, themeStyle } from "./apply-theme";

/**
 * For the page's `<head>`: the colors of every theme, and the script that picks the stored
 * one before the first paint. Both are made from the list of themes. The server renders this
 * once; React leaves the script alone afterwards.
 */
export function ThemeHead() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: themeStyle() }} />
      <script dangerouslySetInnerHTML={{ __html: themeScript() }} />
    </>
  );
}
