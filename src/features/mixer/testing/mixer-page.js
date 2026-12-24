import { createEvent, fireEvent, screen, within } from "@testing-library/react";

/**
 * What a person does on the mixer screen, for tests of the whole Mixer: open a panel, turn
 * a sound on, take something in hand, drag.
 *
 * @param {ReturnType<typeof import("@testing-library/user-event").default.setup>} user
 * @param {ReturnType<typeof within>} [tab] a container's queries; default: the whole page
 */
export function mixerPage(user, tab = screen) {
  /** The button of the home screen that leads to each panel. */
  const KEYS = {
    "Sleep timer": /^Timer/, // with the time left while it runs
    "Gentle drift": /^Drift (on|off)$/,
    "Saved mixes": /^Mixes/, // with the name of the one that is loaded
    Sounds: "Sounds",
  };
  const button = (name) => tab.getByRole("button", { name });
  const keyOf = (/** @type {keyof typeof KEYS} */ title) => button(KEYS[title]);

  /** The screen that is open over the home screen, if any. @returns {HTMLElement | null} */
  const openScreen = () =>
    button(/^(Play|Pause)$/)
      .closest(".loom")
      .querySelector(".one[data-open], .panel[data-open]");

  /** Goes back, step by step, until the home screen is there. */
  async function close() {
    for (let shown = openScreen(); shown; shown = openScreen()) {
      await user.click(shown.querySelector(".bar button"));
    }
  }

  /** Opens a panel from the home screen, unless it is open. @param {keyof typeof KEYS} title */
  async function open(title) {
    if (!tab.queryByRole("dialog", { name: title })) {
      await close();
      await user.click(keyOf(title));
    }
    return within(tab.getByRole("dialog", { name: title }));
  }

  /** The thread of a sound that is shown and not fading out. @param {string} name */
  function level(name) {
    const slider = tab.queryByRole("slider", { name: `${name} level` });
    return slider?.closest("[data-leaving]") ? null : slider;
  }

  const inHand = () => within(tab.getByRole("region", { name: "In hand" }));

  /**
   * Opens a sound's details, or those of the master volume.
   *
   * @param {string} title of the panel
   */
  async function more(title) {
    if (!tab.queryByRole("dialog", { name: title })) {
      const ofMaster = title === "Maximum volume";
      if (!openScreen()?.matches(".one") || (!ofMaster && shown()[0].indexOf(title) !== 0)) {
        await close();
        await user.click(
          ofMaster ? tab.getByRole("slider", { name: "Master volume" }) : level(title),
        );
      }
      await user.click(inHand().getByRole("button", { name: ofMaster ? "Maximum" : "Detail" }));
    }
    return within(tab.getByRole("dialog", { name: title }));
  }

  /** The name and number the instrument shows. */
  const shown = () => [
    inHand().getByRole("heading").textContent,
    inHand().getByRole("status").textContent,
  ];

  return {
    tab,
    keyOf,
    open,
    close,
    isHome: () => openScreen() === null,
    click: (name) => user.click(button(name)),
    level,
    /** @param {string} name */
    isOn: (name) => level(name) !== null,

    /** Turns sounds on or off in the Sounds panel, then closes it. @param {...string} names */
    async toggle(...names) {
      const panel = await open("Sounds");
      const search = panel.getByRole("searchbox", { name: "Search sounds" });
      for (const name of names) {
        fireEvent.change(search, { target: { value: name } });
        await user.click(await panel.findByRole("switch", { name }));
      }
      // The panel keeps its contents while it fades, so an open right after would find this.
      fireEvent.change(search, { target: { value: "" } });
      await close();
    },

    /** Turns a sound off in its details, and goes home. @param {string} name */
    async turnOff(name) {
      const details = await more(name);
      await user.click(details.getByRole("button", { name: `Turn off ${name}` }));
      await close();
    },

    inHand,
    shown,
    /** The exact control of what is in hand. */
    fine: () => inHand().getByRole("slider"),
    more,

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
