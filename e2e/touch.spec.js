import { expect, test } from "@playwright/test";
import { THEMES } from "../src/themes/list";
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

test.describe("double taps", () => {
  /** Two taps, as somebody does who is not sure that the first one counted. */
  async function tapTwice(page, tap, place) {
    await tap(...place);
    await page.waitForTimeout(120);
    await tap(...place);
    await page.waitForTimeout(DOUBLE_TAP_MS);
  }
  const button = (page, name) => page.getByRole("button", { name, exact: true });

  for (const { id: theme } of THEMES) {
    test(`do nothing more than one: ${theme}`, async ({ page }) => {
      const key = "brown-noise:level";
      const { tap, drag } = await start(page, theme, mixOf(3));
      const [x, y] = middle(await boxOf(page, key, ".bar"));
      await drag(x, y, 60);
      await page.waitForTimeout(SETTLE_MS);
      const changed = await storedMix(page);
      expect(changed.sounds["brown-noise"].volume).toBeGreaterThan(0.5);
      const undo = middle(await page.getByRole("button", { name: /^Undo to/ }).boundingBox());
      await tapTwice(page, tap, undo);
      expect((await storedMix(page)).sounds["brown-noise"].volume).toBe(0.46);
      await tap(...middle(await page.getByRole("button", { name: /^Redo to/ }).boundingBox()));
      await expect.poll(() => storedMix(page)).toEqual(changed);
      // What can be tapped is where it was.
      const again = middle(await page.getByRole("button", { name: /^Undo to/ }).boundingBox());
      expect(again).toEqual(undo);

      // Three mixes: load one, delete another.
      await button(page, "Mixes").click();
      for (const name of ["A", "B", "C"]) {
        await page.getByLabel("Mix name").fill(name);
        await button(page, "Save current mix").click();
      }
      const spots = {};
      for (const name of ["Load A", "Load B", "Delete B", "Load C"]) {
        spots[name] = await button(page, name).boundingBox();
      }
      await page.waitForTimeout(DOUBLE_TAP_MS);
      const [bx, by] = middle(spots["Load B"]);
      await tapTwice(page, tap, [bx - 60, by]);
      await expect(button(page, "Load B")).toHaveAttribute("aria-current", "true");
      await expect(page.getByRole("status").filter({ hasText: "Loaded B." })).toBeVisible();
      for (const name of ["Load A", "Load B", "Load C"]) {
        expect(await button(page, name).boundingBox()).toEqual(spots[name]);
      }
      await tapTwice(page, tap, middle(spots["Delete B"]));
      await expect(button(page, "Load B")).toHaveCount(0);
      expect(await button(page, "Load A").boundingBox()).toEqual(spots["Load A"]);
      expect(await button(page, "Load C").boundingBox()).toEqual(spots["Load C"]);
      // And back with one tap, or two.
      await tapTwice(page, tap, middle(await button(page, "Undo").boundingBox()));
      await expect(button(page, "Load B")).toHaveCount(1);
      await expect(page.locator(".mixes [aria-current]")).toHaveCount(1);
    });
  }

  test("choose the theme that was tapped, which stays where it is", async ({ page }) => {
    const { tap } = await start(page, "lantern", mixOf(2));
    await button(page, "Themes").click();
    const choices = page.getByRole("dialog", { name: "Themes" }).locator(".theme-choice");
    await expect(choices).toHaveCount(THEMES.length);
    await page.waitForTimeout(DOUBLE_TAP_MS);
    const places = () =>
      choices.evaluateAll((all) => all.map((one) => one.getBoundingClientRect().top));
    const before = await places();
    for (const index of [2, 1, 0]) {
      await tapTwice(page, tap, middle(await choices.nth(index).boundingBox()));
      await expect(page.locator("html")).toHaveAttribute("data-theme", THEMES[index].id);
      expect(await places()).toEqual(before);
    }
  });
});

test.describe("the words at the foot", () => {
  test.use({ viewport: { width: 360, height: 740 } });
  const LONG = "crickets-montenegro-beach"; // Night cicadas above a small beach (Montenegro)

  for (const { id: theme } of THEMES) {
    test(`stay on the screen, and say what is set: ${theme}`, async ({ page }) => {
      const mix = { masterVolume: 0.5, sounds: { [LONG]: { enabled: true, volume: 0.9 } } };
      const { tap } = await start(page, theme, mix);
      const words = () =>
        page.locator(".dial-words").evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          const rects = [...range.getClientRects()].filter(({ width }) => width > 0);
          const part = element.querySelector(".dial-part");
          return {
            left: Math.min(...rects.map(({ left }) => left)),
            right: Math.max(...rects.map(({ right }) => right)),
            isCut: part !== null && part.scrollWidth > part.clientWidth,
            part: part?.textContent,
          };
        });
      await tap(...middle(await boxOf(page, `${LONG}:level`, ".bar")));
      await page.waitForTimeout(SETTLE_MS);
      const { left, right } = await words();
      expect(left).toBeGreaterThanOrEqual(15);
      expect(right).toBeLessThanOrEqual(345);

      await page.getByRole("button", { name: "Detail", exact: true }).click();
      await page.waitForTimeout(SETTLE_MS);
      await tap(...middle(await boxOf(page, `${LONG}:balance`, ".bar")));
      await page.waitForTimeout(SETTLE_MS);
      const balance = await words();
      expect(balance).toMatchObject({ part: "balance", isCut: false });
      expect(balance.right).toBeLessThanOrEqual(345);

      // At rest the sheet keeps its ground, and nothing on it is dimmed twice.
      const lights = await page.evaluate(() => {
        document.documentElement.dataset.resting = "";
        document.head.insertAdjacentHTML(
          "beforeend",
          "<style>* { transition: none !important }</style>",
        );
        const lightOf = (selector) => {
          let light = 1;
          for (let at = document.querySelector(selector); at; at = at.parentElement) {
            light *= Number(getComputedStyle(at).opacity);
          }
          return light;
        };
        return [".sheet[data-open]", ".sheet[data-open] .bar-name", ".dial-words", ".key"].map(
          lightOf,
        );
      });
      expect(lights).toEqual([1, 0.5, 0.5, 0.5]);
    });
  }
});
