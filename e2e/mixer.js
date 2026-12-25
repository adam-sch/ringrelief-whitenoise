import { expect } from "@playwright/test";

/**
 * Page errors and console errors seen from now on; a test fails if there are any.
 *
 * @param {import("@playwright/test").Page} page
 * @returns {string[]}
 */
export function collectProblems(page) {
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    // The offline tests fetch a file on purpose that can't load.
    if (message.type() === "error" && !message.location().url.includes("/not-saved-")) {
      problems.push(message.text());
    }
  });
  return problems;
}

/** Opens a sheet with its key. @param {string | RegExp} key @param {string} title */
export async function openSheet(page, key, title) {
  await page.getByRole("button", { name: key, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: title });
  await expect(sheet).toBeVisible();
  return sheet;
}

/** Closes it and waits until it is gone. */
export async function closeSheet(sheet) {
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toBeHidden();
}

/** Turns sounds on in the list of sounds, then closes it. */
export async function turnOn(page, ...names) {
  const sheet = await openSheet(page, "Add", "Sounds");
  for (const name of names) {
    await sheet.getByRole("searchbox", { name: "Search sounds" }).fill(name);
    const row = sheet.getByRole("switch", { name, exact: true });
    await row.click();
    await expect(row).toBeChecked();
  }
  await closeSheet(sheet);
}

/** The level of every sound that is on. */
export const bars = (page) =>
  page.getByRole("list", { name: "Sounds that are on" }).getByRole("slider", { name: / level$/ });

export const playbackState = (page) => page.evaluate(() => navigator.mediaSession.playbackState);

/** The mix as it is stored, once everything on the way there has been written. */
export const storedMix = (page) =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage.getItem("ringrelief:mixer:v1"));
  });

/** Waits until something has come to its place. @param {import("@playwright/test").Locator} it */
export async function atRest(it) {
  let last = "";
  await expect
    .poll(async () => {
      const before = last;
      last = JSON.stringify(await it.boundingBox());
      return before === last;
    })
    .toBe(true);
  return it.boundingBox();
}

/**
 * How large a fingertip is, px. Chrome gives a touch to something nearby that can be clicked,
 * if the finger covers it as well, so this has to be true to life.
 */
const FINGER = { radiusX: 11, radiusY: 13 };

/**
 * Real touches, so the browser decides between scrolling and dragging as on a phone.
 *
 * @param {import("@playwright/test").Page} page
 */
export async function touchscreen(page) {
  const session = await page.context().newCDPSession(page);
  const send = (type, ...points) =>
    session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map((point) => ({ ...FINGER, ...point })),
    });
  /**
   * Drags from a point, slowly enough for the finger to be followed.
   *
   * @param {number} x @param {number} y @param {number} dx @param {number} [dy]
   */
  async function drag(x, y, dx, dy = 0) {
    await send("touchStart", { x, y });
    for (let step = 1; step <= 12; step++) {
      await send("touchMove", { x: x + (dx * step) / 12, y: y + (dy * step) / 12 });
      await page.waitForTimeout(16);
    }
    await page.waitForTimeout(150); // it comes to rest before it lifts
    await send("touchEnd");
  }
  return {
    drag,
    /**
     * Drags from the middle of an element.
     *
     * @param {import("@playwright/test").Locator} it
     * @param {number} dx @param {number} [dy]
     * @param {number} [from] where across its width it starts, 0 to 1
     */
    async swipe(it, dx, dy = 0, from = 0.5) {
      const box = await atRest(it);
      await drag(box.x + box.width * from, box.y + box.height / 2, dx, dy);
    },
    /** Puts a finger down and takes it away without a click. @param {number} x @param {number} y */
    async feel(x, y) {
      await send("touchStart", { x, y });
      await send("touchCancel");
    },
    /** @param {number} x @param {number} y */
    async tap(x, y) {
      await send("touchStart", { x, y });
      await send("touchEnd");
    },
  };
}
