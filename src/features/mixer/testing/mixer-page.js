import { createEvent, fireEvent, screen, within } from "@testing-library/react";

/**
 * What a person does on the mixer screen, for tests of the whole Mixer: open a panel, turn
 * a sound on, take something in hand, drag.
 *
 * @param {ReturnType<typeof import("@testing-library/user-event").default.setup>} user
 * @param {ReturnType<typeof within>} [tab] a container's queries; default: the whole page
 */
export function mixerPage(user, tab = screen) {
  const KEYS = {
    "Sleep timer": /^Timer/, // with the time left while it runs
    "Gentle drift": /^Drift (on|off)$/,
    "Saved mixes": "Mixes",
    Sounds: "Sounds",
  };
  const button = (name) => tab.getByRole("button", { name });

  /** @param {keyof typeof KEYS} title */
  const keyOf = (title) =>
    within(tab.getByRole("navigation", { name: "Controls" })).getByRole("button", {
      name: KEYS[title],
    });

  /** Opens a panel with its key, unless it is open. @param {keyof typeof KEYS} title */
  async function open(title) {
    const key = keyOf(title);
    if (key.getAttribute("aria-expanded") !== "true") await user.click(key);
    return within(tab.getByRole("dialog", { name: title }));
  }

  async function close() {
    const panel = tab.queryByRole("dialog");
    if (panel) await user.click(within(panel).getByRole("button", { name: "Close" }));
  }

  /** The thread of a sound that is shown and not fading out. @param {string} name */
  function level(name) {
    const slider = tab.queryByRole("slider", { name: `${name} level` });
    return slider?.closest("[data-leaving]") ? null : slider;
  }

  const inHand = () => within(tab.getByRole("region", { name: "In hand" }));

  return {
    tab,
    keyOf,
    open,
    close,
    click: (name) => user.click(button(name)),
    level,
    /** @param {string} name */
    isOn: (name) => (level(name)?.getAttribute("aria-valuetext") ?? "Off") !== "Off",

    /** Turns sounds on or off in the Sounds panel, then closes it. @param {...string} names */
    async toggle(...names) {
      const panel = await open("Sounds");
      for (const name of names) {
        if (!panel.queryByRole("switch", { name })) {
          await user.click(panel.getByRole("button", { name: "All" }));
        }
        await user.click(panel.getByRole("switch", { name }));
      }
      await close();
    },

    inHand,
    /** The name and number the instrument shows. */
    shown: () => [
      inHand().getByRole("heading").textContent,
      inHand().getByRole("status").textContent,
    ],
    /** The exact control of what is in hand. */
    fine: () => inHand().getByRole("slider"),
    /** Opens what else the thing in hand has. @param {string} title of the panel */
    async more(title) {
      const key = inHand().getByRole("button", { name: "More" });
      if (key.getAttribute("aria-expanded") !== "true") await user.click(key);
      return within(tab.getByRole("dialog", { name: title }));
    },

    /** @param {string} name */
    async saveMix(name) {
      const mixes = await open("Saved mixes");
      await user.type(mixes.getByRole("textbox", { name: "Mix name" }), name);
      await user.click(mixes.getByRole("button", { name: "Save current mix" }));
    },
  };
}

/** Every element is this wide in `drag`: 400 px of travel between the knot's end positions. */
export const TEST_WIDTH_PX = 422;

/**
 * A slow, sideways drag with a finger that comes to rest before it lifts. The first 12 px
 * only tell the app that it is a drag; `dx` comes on top.
 *
 * @param {Element} element
 * @param {number} dx
 * @param {() => void} [beforeLift]
 */
export function drag(element, dx, beforeLift = () => {}) {
  const start = 200;
  let time = 0;
  /** @param {string} type @param {number} x */
  function send(type, x) {
    const at = { clientX: x, clientY: 10, pointerId: 1, isPrimary: true, button: 0 };
    const event = createEvent[type](element, at);
    Object.defineProperty(event, "timeStamp", { value: (time += 200) });
    fireEvent(element, event);
  }
  const lock = start + Math.sign(dx) * 12;
  send("pointerDown", start);
  send("pointerMove", lock);
  send("pointerMove", lock + dx / 2);
  send("pointerMove", lock + dx);
  beforeLift();
  send("pointerUp", lock + dx);
}
