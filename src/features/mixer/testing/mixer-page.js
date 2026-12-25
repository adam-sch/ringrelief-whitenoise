import { createEvent, fireEvent, screen, within } from "@testing-library/react";

/**
 * What a person does on the mixer screen, for tests of the whole Mixer: open a sheet, turn
 * a sound on, take something in hand, drag.
 *
 * @param {ReturnType<typeof import("@testing-library/user-event").default.setup>} user
 * @param {ReturnType<typeof within>} [tab] a container's queries; default: the whole page
 */
export function mixerPage(user, tab = screen) {
  /** What opens each sheet. */
  const KEYS = {
    "Sleep timer": /^Timer/, // with the time left while it runs
    "Gentle drift": /^Drift (on|off)$/,
    "Saved mixes": /^Mixes/, // with the name of the one that is loaded
    Sounds: "Add",
    Themes: "Themes",
  };
  const button = (name) => tab.getByRole("button", { name });
  const keyOf = (/** @type {keyof typeof KEYS} */ title) => button(KEYS[title]);
  const openSheet = () => tab.queryByRole("dialog");

  async function close() {
    const sheet = openSheet();
    if (sheet) await user.click(within(sheet).getByRole("button", { name: "Close" }));
  }

  /** Opens a sheet, unless it is open. @param {keyof typeof KEYS} title */
  async function open(title) {
    if (!tab.queryByRole("dialog", { name: title })) {
      await close();
      await user.click(keyOf(title));
    }
    return within(tab.getByRole("dialog", { name: title }));
  }

  /** The bar of a sound that is on. @param {string} name */
  function level(name) {
    const slider = tab.queryByRole("slider", { name: `${name} level` });
    // Off, or fading out. A sheet over the rows makes them inert too, further up.
    const isGone = slider?.closest("[data-leaving], [data-off]");
    return isGone ? null : slider;
  }

  const inHand = () => within(tab.getByRole("region", { name: "In hand" }));
  const barOf = (title) =>
    title === "Master volume" ? tab.getByRole("slider", { name: title }) : level(title);

  /** Opens the detail of a sound, or of the master volume. @param {string} title */
  async function more(title) {
    if (!tab.queryByRole("dialog", { name: title })) {
      await close();
      await user.click(barOf(title));
      await user.click(inHand().getByRole("button", { name: "Detail" }));
    }
    return within(tab.getByRole("dialog", { name: title }));
  }

  return {
    tab,
    keyOf,
    open,
    close,
    click: (name) => user.click(button(name)),
    level,
    /** @param {string} name */
    isOn: (name) => level(name) !== null,

    /** Turns sounds on or off in the list of sounds, then closes it. @param {...string} names */
    async toggle(...names) {
      const sheet = await open("Sounds");
      const search = sheet.getByRole("searchbox", { name: "Search sounds" });
      for (const name of names) {
        fireEvent.change(search, { target: { value: name } });
        await user.click(await sheet.findByRole("switch", { name }));
      }
      // The sheet keeps its contents while it fades, so an open right after would find this.
      fireEvent.change(search, { target: { value: "" } });
      await close();
    },

    /** Turns a sound off in its detail, which closes it. @param {string} name */
    async turnOff(name) {
      const detail = await more(name);
      await user.click(detail.getByRole("button", { name: `Turn off ${name}` }));
    },

    inHand,
    /** The name and number at the foot. */
    shown: () => [
      inHand().getByRole("heading").textContent,
      inHand().getByRole("status").textContent,
    ],
    /** The fine slider of what is in hand. */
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

/** Every element is this wide in `drag`: the knob then travels 400 px from end to end. */
export const TEST_WIDTH_PX = 410;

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
