import { ThemeChoices } from "@/features/theme";
import { Panel } from "./Panel";

/**
 * How the app looks. The rest of it stays as it is: nothing is reloaded, and what plays goes on.
 *
 * @param {{ open: boolean, onClose: () => void }} props
 */
export function ThemesPanel({ open, onClose }) {
  return (
    <Panel open={open} title="Themes" hangs onClose={onClose}>
      <ThemeChoices />
    </Panel>
  );
}
