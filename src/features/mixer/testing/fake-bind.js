import { describeHeld, describeTimer } from "../facets";
import { createInitialState } from "../mixer-state";

const nothing = () => {};

/**
 * What `Bar` needs, as `Mixer.jsx` makes it, for tests of a panel on its own.
 *
 * @param {string} id
 * @param {import("../facets").Facet} facet
 * @param {object} [changes]
 * @param {import("../mixer-state").MixerState} [changes.state]
 */
export function fakeBind(id, facet, { state = createInitialState(), ...changes } = {}) {
  return {
    held: id === "timer" ? describeTimer(0) : describeHeld(state, { id, facet }, null),
    isHeld: false,
    dragging: null,
    look: { way: "middle", themeId: "lantern", needleRef: { current: null } },
    onTake: nothing,
    onDragging: nothing,
    onChange: nothing,
    onChanged: nothing,
    onStep: nothing,
    onSettle: nothing,
    ...changes,
  };
}
