import { expect, test } from "@playwright/test";
import { bars, collectProblems, storedMix, touchscreen } from "./mixer";

/** What moves in the row theme has come to rest and can be touched again, ms. */
const SETTLE_MS = 1000;
/** Where the scale meets the bar a touch may already be a fine one this far inside the bar, px. */
const SEAM_PX = 4;
/** The air above a name may still belong to the row above it, px. */
const AIR_PX = 4;
/** Longer than a double tap: only then a second tap at the same place counts, ms. */
const DOUBLE_TAP_MS = 700;

const IDS = ["brown-noise", "pink-noise", "rain-spring-city", "white-noise"];
const LEVELS = [0.46, 0.4, 0.345, 0.3];
const mixOf = (count) => ({
  masterVolume: 0.5,
  drift: false,
  sounds: Object.fromEntries(
    IDS.slice(0, count).map((id, i) => [id, { enabled: true, volume: LEVELS[i] }]),
  ),
});

let problems;
test.beforeEach(({ page }) => {
  problems = collectProblems(page);
});
test.afterEach(() => {
  expect(problems).toEqual([]);
});

/** @param {import("@playwright/test").Page} page @param {string} theme @param {object} mix */
async function start(page, theme, mix) {
  await page.addInitScript(
    ([id, stored]) => {
      localStorage.setItem("ringrelief:theme:v1", JSON.stringify(id));
      localStorage.setItem("ringrelief:mixer:v1", JSON.stringify(stored));
    },
    [theme, mix],
  );
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect(bars(page)).toHaveCount(Object.keys(mix.sounds).length);
  await page.waitForTimeout(500); // the first touch would only end the start of the app
  return touchscreen(page);
}

const lane = (page, key) => page.locator(`[data-bar="${key}"]`);
const boxOf = (page, key, part) => lane(page, key).locator(part).boundingBox();
const middle = ({ x, y, width, height }) => [x + width / 2, y + height / 2];

/**
 * Puts a finger on every bar there is, from its top to its bottom, and compares what is seen
 * there with what has taken the touch.
 *
 * @param {import("@playwright/test").Page} page
 * @param {(x: number, y: number) => Promise<void>} feel
 * @returns {Promise<string[]>} the places where they differ
 */
async function findWrongParts(page, feel) {
  const parts = await page.evaluate(() => {
    window.touched = [];
    window.noteTouch ??= ({ target }) => {
      const key = target.closest("[data-bar]")?.dataset.bar;
      window.touched.push(`${key} ${target.closest(".face-grip") ? "fine" : "coarse"}`);
    };
    window.addEventListener("pointerdown", window.noteTouch, { capture: true });
    const list = document.querySelector(".scroller").getBoundingClientRect();
    return [...document.querySelectorAll(".rows [data-bar], .master [data-bar]")].flatMap((row) =>
      [...row.querySelectorAll(".bar-words, .bar-track, .face")].map((part) => {
        const { top, bottom } = part.getBoundingClientRect();
        const { className: name } = part;
        return {
          name,
          key: row.dataset.bar,
          top: row.closest(".rows") ? Math.max(top, list.top) : top,
          bottom: row.closest(".rows") ? Math.min(bottom, list.bottom) : bottom,
          // Above the scale of a bar that opens upward stand its words.
          isFine:
            name === "face" || (name === "bar-words" && row.matches("[data-open][data-rising]")),
          isOpen: row.hasAttribute("data-open"),
        };
      }),
    );
  });
  const expected = [];
  for (const { name, key, top, bottom, isFine, isOpen } of parts) {
    for (let y = Math.ceil(top) + 0.5; y < bottom; y += 3) {
      const isSeam = isOpen && name === "bar-track" && Math.min(y - top, bottom - y) <= SEAM_PX;
      if (name === "bar-words" && y - top < AIR_PX) continue;
      expected.push({
        place: `${key} ${name} ${y - top} px`,
        right: isSeam ? [`${key} fine`, `${key} coarse`] : [`${key} ${isFine ? "fine" : "coarse"}`],
      });
      await feel((expected.length * 83) % page.viewportSize().width, y);
    }
  }
  const touched = await page.evaluate(() => {
    window.removeEventListener("pointerdown", window.noteTouch, { capture: true });
    return window.touched;
  });
  expect(touched).toHaveLength(expected.length);
  return expected.flatMap(({ place, right }, i) =>
    right.includes(touched[i]) ? [] : [`${place}: ${touched[i]}`],
  );
}

for (const viewport of [
  { width: 412, height: 915 },
  { width: 360, height: 740 },
]) {
  test.describe(`a bar that opens in its row, ${viewport.width} wide`, () => {
    test.use({ viewport });
    const value = (page, key) =>
      lane(page, key)
        .getByRole("slider")
        .inputValue()
        .then((text) => Number(text));

    test("what is seen is what is touched", async ({ page }) => {
      test.setTimeout(90_000);
      const { tap, feel } = await start(page, "timber", mixOf(4));
      const keys = [...IDS.slice(0, 4).map((id) => `${id}:level`), "master:level"];
      for (const key of keys) {
        await tap(...middle(await boxOf(page, key, ".bar-words")));
        await expect(lane(page, key)).toHaveAttribute("data-open", "");
        await page.waitForTimeout(SETTLE_MS);
        expect(await findWrongParts(page, feel), `with ${key} open`).toEqual([]);
      }
    });

    test("the whole face is fine, and every row that made way can be set", async ({ page }) => {
      test.setTimeout(90_000);
      const { tap, drag } = await start(page, "timber", mixOf(3));
      const opened = ["brown-noise:level", "rain-spring-city:level", "master:level"];
      for (const key of opened) {
        await tap(...middle(await boxOf(page, key, ".bar-words")));
        await page.waitForTimeout(SETTLE_MS);
        const face = await boxOf(page, key, ".face");
        for (const at of [1, 12, face.height / 2, face.height - 12, face.height - 1]) {
          const before = await value(page, key);
          await drag(120, face.y + at, 80);
          const moved = (await value(page, key)) - before;
          expect(moved, `${key}, ${at} px down its face`).toBeGreaterThan(0.4);
          expect(moved, `${key}, ${at} px down its face`).toBeLessThan(1.2);
        }
      }

      // The words, the bar and the end of it, in a row that has moved.
      const parts = [
        [".bar-words", 0.2],
        [".bar-words", 0.8],
        [".bar-track", 0.5],
        [".bar-track", 0.95],
      ];
      for (const [part, at] of parts) {
        await tap(...middle(await boxOf(page, "brown-noise:level", ".bar-words")));
        await page.waitForTimeout(SETTLE_MS);
        const key = "pink-noise:level";
        const others = { ...(await storedMix(page)).sounds };
        const before = await value(page, key);
        const box = await boxOf(page, key, part);
        await drag(viewport.width / 2, box.y + box.height * at, 60);
        expect(await value(page, key), `${part} at ${at}`).toBeGreaterThan(before + 8);
        expect((await storedMix(page)).sounds["brown-noise"]).toEqual(others["brown-noise"]);
        await page.waitForTimeout(SETTLE_MS);
      }
    });

    test("a tap on a row that is still moving takes nothing", async ({ page }) => {
      const { tap } = await start(page, "timber", mixOf(4));
      const [first, , third] = IDS.map((id) => `${id}:level`);
      const mix = await storedMix(page);
      const old = middle(await boxOf(page, third, ".bar-words"));
      await tap(...middle(await boxOf(page, first, ".bar-words")));
      for (let i = 0; i < 5; i++) {
        await page.waitForTimeout(110);
        await tap(...old);
      }
      await expect(lane(page, first)).toHaveAttribute("data-open", "");
      await page.waitForTimeout(SETTLE_MS);
      await tap(...middle(await boxOf(page, third, ".bar-words")));
      await expect(lane(page, third)).toHaveAttribute("data-open", "");
      expect(await storedMix(page)).toEqual(mix);
    });
  });
}
