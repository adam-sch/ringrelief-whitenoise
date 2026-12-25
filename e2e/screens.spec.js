import { expect, test } from "@playwright/test";
import { SOUNDS } from "../src/data/sounds";
import { THEMES } from "../src/themes/list";
import { bars, closeSheet, collectProblems, openSheet, playbackState } from "./mixer";

const MIX = {
  masterVolume: 0.6,
  drift: true,
  sounds: {
    "pink-noise": { enabled: true, volume: 0.4 },
    "brown-noise": { enabled: true, volume: 0.5 },
  },
};

let problems;
test.beforeEach(({ page }) => {
  problems = collectProblems(page);
});
test.afterEach(() => {
  expect(problems).toEqual([]);
});

/** @param {number} [count] of sounds that are on */
async function start(page, theme, count = 2) {
  const more = SOUNDS.filter(({ id }) => !(id in MIX.sounds)).slice(0, count - 2);
  const sounds = {
    ...MIX.sounds,
    ...Object.fromEntries(more.map(({ id }) => [id, { enabled: true, volume: 0.3 }])),
  };
  await page.addInitScript(
    ([id, mix]) => {
      localStorage.setItem("ringrelief:theme:v1", JSON.stringify(id));
      localStorage.setItem("ringrelief:mixer:v1", JSON.stringify(mix));
    },
    [theme, { ...MIX, sounds }],
  );
  await page.goto("/");
  await expect(bars(page)).toHaveCount(count);
}

/** Everything that makes the browser draw in the next `ms`. */
const watchDrawing = (page, ms) =>
  page.evaluate(async (time) => {
    const seen = [];
    const observer = new MutationObserver((changes) => {
      for (const { type, attributeName, target } of changes) {
        seen.push(
          `${type} ${attributeName} ${target.className ?? target.parentElement?.className}`,
        );
      }
    });
    observer.observe(document, {
      subtree: true,
      attributes: true,
      childList: true,
      characterData: true,
    });
    const { requestAnimationFrame: original } = window;
    window.requestAnimationFrame = (callback) => {
      seen.push("frame");
      return original.call(window, callback);
    };
    const { drawImage } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.drawImage = function (...args) {
      seen.push("picture");
      return drawImage.apply(this, args);
    };
    const end = performance.now() + time;
    while (performance.now() < end) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      for (const animation of document.getAnimations()) {
        seen.push(`animation ${animation.transitionProperty} ${animation.effect.target.className}`);
      }
    }
    observer.disconnect();
    window.requestAnimationFrame = original;
    CanvasRenderingContext2D.prototype.drawImage = drawImage;
    return [...new Set(seen)];
  }, ms);

for (const { id: theme } of THEMES) {
  test(`draws nothing at rest, and goes on when woken: ${theme}`, async ({ page }) => {
    await start(page, theme);
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await expect.poll(() => playbackState(page)).toBe("playing");
    const drifting = (seen) => seen.some((what) => what.includes("bar-fill"));
    await expect.poll(async () => drifting(await watchDrawing(page, 600))).toBe(true);

    await page.evaluate(() => (document.documentElement.dataset.resting = ""));
    await page.waitForTimeout(7000); // it dims slowly
    expect(await watchDrawing(page, 3000)).toEqual([]);

    await page.evaluate(() => delete document.documentElement.dataset.resting);
    await expect.poll(async () => drifting(await watchDrawing(page, 600))).toBe(true);
  });

  test.describe("a phone on its side", () => {
    test.use({ viewport: { width: 915, height: 412 } });

    test(`keeps the logo beside the rows, and the themes behind it: ${theme}`, async ({ page }) => {
      await start(page, theme);
      const logo = page.getByRole("button", { name: "Themes", exact: true });
      const { x, y, width, height } = await logo.boundingBox();
      expect(x).toBeGreaterThan(700);
      const isOnTop = () =>
        logo.evaluate(
          (element, at) => element.contains(document.elementFromPoint(...at)),
          [x + width / 2, y + height / 2],
        );
      expect(await isOnTop()).toBe(true);
      // Also while the master volume is open, which moves the edge of the rows.
      await page.locator(".master .bar").click();
      await page.waitForTimeout(900);
      expect(await isOnTop()).toBe(true);
      await page.touchscreen.tap(x + width / 2, y + height / 2);
      await expect(page.getByRole("dialog", { name: "Themes" })).toBeVisible();
    });
  });

  test(`lets the last bar be moved clear of a notice: ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await start(page, theme, 8);
    const mixes = await openSheet(page, /^Mixes/, "Saved mixes");
    await mixes.getByLabel("Mix name").fill("Evening");
    await mixes.getByRole("button", { name: "Save current mix" }).click();
    await mixes.getByRole("button", { name: "Load Evening" }).click();
    await closeSheet(mixes);
    const notice = page.locator(".notices");
    await expect(notice).toBeVisible();
    await page.locator(".scroller").evaluate((list) => list.scrollTo(0, list.scrollHeight));
    await page.waitForTimeout(800);
    const last = await page.locator(".rows .bar").last().boundingBox();
    expect(last.y + last.height).toBeLessThanOrEqual((await notice.boundingBox()).y + 1);
  });

  test.describe("a very low window", () => {
    test.use({ viewport: { width: 320, height: 200 } });

    test(`scrolls as one column, where all can be reached: ${theme}`, async ({ page }) => {
      await start(page, theme);
      const parts = () =>
        page.evaluate(() =>
          [".head", ".rows .lane", ".master .bar", ".keys"].flatMap((selector) =>
            [...document.querySelectorAll(selector)].map((element) => {
              const { top, bottom, left, right } = element.getBoundingClientRect();
              return { top: top + window.scrollY, bottom: bottom + window.scrollY, left, right };
            }),
          ),
        );
      const inOneColumn = (boxes) =>
        boxes.length === 5 &&
        boxes.every(
          ({ top, left, right }, i) =>
            left >= 0 && right <= 320 && (i === 0 || top >= boxes[i - 1].bottom - 1),
        );
      await expect.poll(async () => inOneColumn(await parts())).toBe(true); // the rows open slowly

      const themes = await openSheet(page, "Themes", "Themes");
      await expect(themes.getByRole("heading", { name: "Themes" })).toBeInViewport();
      const next = THEMES.find(({ id }) => id !== theme);
      await themes.getByRole("button", { name: new RegExp(`^${next.name}`) }).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", next.id);
      await closeSheet(themes);
      const sounds = await openSheet(page, "Add", "Sounds");
      await expect(sounds.getByRole("heading", { name: "Sounds" })).toBeInViewport();
      await closeSheet(sounds);
      await page.locator(".bar").first().click();
      await expect(page.getByRole("region", { name: "In hand" })).toBeAttached();
      await expect(bars(page)).toHaveCount(2);
    });
  });
}

test("draws the fine scale again when the browser took it away", async ({ page }) => {
  await start(page, "lantern");
  const canvas = page.locator(".tape > canvas");
  const isDrawn = () =>
    canvas.evaluate((element) => {
      const { data } = element.getContext("2d").getImageData(0, 0, element.width, element.height);
      return data.some((value) => value > 0);
    });
  await expect.poll(isDrawn).toBe(true);
  await canvas.evaluate((element) => {
    element.getContext("2d").reset(); // what a lost context leaves
    element.dispatchEvent(new Event("contextrestored"));
  });
  expect(await isDrawn()).toBe(true);
});

test("shows every value in the colors of the system", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  for (const { id } of THEMES) {
    await start(page, id);
    const colors = await page.evaluate(() => {
      const of = (selector) => getComputedStyle(document.querySelector(selector)).backgroundColor;
      const ground = getComputedStyle(document.documentElement).backgroundColor;
      const parts = [".bar-rest", ".bar-fill", ".bar-knob"];
      return parts.map((part) => [of(`.rows ${part}`), of(`.master ${part}`), ground]);
    });
    for (const [row, master, ground] of colors) {
      expect(row).not.toBe(ground);
      expect(master).not.toBe(ground);
    }
    const sheet = await openSheet(page, "Themes", "Themes");
    const marks = await sheet
      .locator(".theme-choice canvas")
      .evaluateAll((all) => all.filter((one) => getComputedStyle(one).outlineStyle === "solid"));
    expect(marks).toHaveLength(1);
    await closeSheet(sheet);
  }
});
