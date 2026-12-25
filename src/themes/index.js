import { scene as lantern } from "./lantern/scene";
import { THEMES } from "./list";
import { scene as timber } from "./timber/scene";
import { scene as water } from "./water/scene";

const SCENES = { lantern, water, timber };

/**
 * Complete themes. Only code that runs in the browser imports this; the server uses list.js.
 *
 * @typedef {import("./list").ThemeInfo & { scene: import("./scene-types").CreateScene }} Theme
 * @type {readonly Theme[]}
 */
export const themes = Object.freeze(THEMES.map((theme) => ({ ...theme, scene: SCENES[theme.id] })));
