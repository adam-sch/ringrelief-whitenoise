import { expect, test } from "@playwright/test";
import { SOUNDS } from "../src/data/sounds";
import { THEMES } from "../src/themes/list";
import {
  atRest,
  bars,
  closeSheet,
  collectProblems,
  openSheet,
  playbackState,
  storedMix,
  touchscreen,
  turnOn,
} from "./mixer";

/** A knob keeps this far from the edges of the screen; see INSET_PX in scale-view.js. */
const INSET_PX = 5;

/** Rows that make way ignore touches until a moment after they have come to rest, ms. */
const SETTLE_MS = 1000;

let problems;
test.beforeEach(({ page }) => {
  problems = collectProblems(page);
});
test.afterEach(() => {
  expect(problems).toEqual([]);
});

/** Starts with a theme that was chosen earlier, and with a mix if one is given. */
async function start(page, themeId, mix) {
  await page.addInitScript(
    ([theme, stored]) => {
      if (localStorage.getItem("ringrelief:theme:v1")) return; // a reload keeps what is there
      localStorage.setItem("ringrelief:theme:v1", JSON.stringify(theme));
      if (stored) localStorage.setItem("ringrelief:mixer:v1", JSON.stringify(stored));
    },
    [themeId, mix],
  );
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", themeId);
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
}

for (const { id: theme, name: themeName, scale: way } of THEMES) {
  test.describe(themeName, () => {
    /** The slider of a bar, and the bar itself. */
    const slider = (page, name) => page.getByRole("slider", { name, exact: true });
    const bar = (page, name) => page.locator(".bar", { has: slider(page, name) });
    const valueOf = async (page, name) => Number(await slider(page, name).inputValue());
    /** The fine scale: at the foot, or in the row that has opened. */
    const fineScale = (page) =>
      page.locator(way === "row" ? ".lane[data-open] .face-grip" : ".dial .tape");
    const inHand = (page) => page.getByRole("region", { name: "In hand" });

    test("sets a level over the whole range and finely, with real touches", async ({ page }) => {
      const LEVEL = "Pink noise level";
      await start(page, theme);
      await turnOn(page, "Pink noise");
      const { swipe } = await touchscreen(page);
      const { width } = page.viewportSize();
      const box = await atRest(bar(page, LEVEL));
      expect([box.x, box.width]).toEqual([0, width]);
      const before = await valueOf(page, LEVEL);

      // Up and down belongs to the page.
      await swipe(bar(page, LEVEL), 12, -150);
      expect(await valueOf(page, LEVEL)).toBe(before);

      const travel = width - 2 * INSET_PX;
      await swipe(bar(page, LEVEL), travel / 4);
      await expect.poll(() => valueOf(page, LEVEL)).toBeGreaterThan(before + 19);
      const coarse = await valueOf(page, LEVEL);
      expect(coarse).toBeLessThan(before + 26);
      await expect(inHand(page).getByRole("heading")).toHaveText("Pink noise");

      // The same distance on the fine scale is about a percent; it is as wide as the screen.
      const fine = await atRest(fineScale(page));
      expect([fine.x, fine.width]).toEqual([0, width]);
      await swipe(fineScale(page), 92);
      await expect.poll(() => valueOf(page, LEVEL)).toBeCloseTo(coarse + 1, 0);
      const finely = await valueOf(page, LEVEL);
      expect(finely - coarse).toBeGreaterThan(0.7);
      expect(finely - coarse).toBeLessThan(1.1);

      // Nothing moves on its own after that.
      await page.waitForTimeout(1500);
      expect(await valueOf(page, LEVEL)).toBe(finely);

      // Both ends can be reached.
      await swipe(bar(page, LEVEL), -width + 20, 0, 0.98);
      await swipe(bar(page, LEVEL), -width + 20, 0, 0.98);
      expect(await valueOf(page, LEVEL)).toBe(0);
      await swipe(bar(page, LEVEL), width - 20, 0, 0.02);
      await swipe(bar(page, LEVEL), width - 20, 0, 0.02);
      expect(await valueOf(page, LEVEL)).toBe(100);

      const scrolled = await page.evaluate(() => {
        window.scrollTo(0, 500);
        const { scrollHeight, scrollWidth, clientHeight, clientWidth } = document.documentElement;
        return [window.scrollY, scrollHeight - clientHeight, scrollWidth - clientWidth];
      });
      expect(scrolled).toEqual([0, 0, 0]);
    });

    test("has everything else about a sound within reach", async ({ page }) => {
      await start(page, theme, { sounds: { "pink-noise": { enabled: true, volume: 0.4 } } });
      const { swipe } = await touchscreen(page);
      await turnOn(page, "Pure tone", "Calm seawash");
      await page.waitForTimeout(SETTLE_MS);

      await swipe(bar(page, "Pure tone pitch"), 60);
      await expect(inHand(page).getByRole("heading")).toHaveText("Pure tone pitch");
      await expect(slider(page, "Pure tone pitch")).not.toHaveAttribute(
        "aria-valuetext",
        "1000 Hz",
      );
      await page.getByRole("button", { name: "Undo to 1000 Hz" }).click();
      await expect(slider(page, "Pure tone pitch")).toHaveAttribute("aria-valuetext", "1000 Hz");
      await expect(page.getByRole("button", { name: /^Redo to/ })).toBeVisible();

      // Detail: the credit, and off and on again.
      await atRest(bar(page, "Calm seawash level"));
      await page.waitForTimeout(SETTLE_MS);
      await bar(page, "Calm seawash level").click();
      const detail = await openSheet(page, "Detail", "Calm seawash");
      await swipe(bar(page, "Calm seawash balance"), 50);
      await expect(slider(page, "Calm seawash balance")).toHaveAttribute(
        "aria-valuetext",
        /right$/,
      );
      const credit = detail.getByRole("link", { name: /^CC/ });
      await credit.scrollIntoViewIfNeeded();
      await expect(credit).toBeVisible();
      await detail.getByRole("button", { name: "Turn off Calm seawash" }).click();
      await expect(detail).toBeHidden();
      await expect(bars(page)).toHaveCount(2);
      const list = page.getByRole("list", { name: "Sounds that are on" });
      await list.getByRole("button", { name: "Turn on Calm seawash" }).click();
      await expect(bars(page)).toHaveCount(3);

      const drift = await openSheet(page, /^Drift/, "Gentle drift");
      await drift.getByRole("switch", { name: "Gentle drift" }).click();
      await swipe(bar(page, "How often"), 80);
      await expect(slider(page, "How often")).not.toHaveAttribute("aria-valuetext", "Every 8 s");
      await expect(page.getByRole("button", { name: "Drift on" })).toBeVisible();

      const timer = await openSheet(page, /^Timer/, "Sleep timer");
      await timer.getByRole("button", { name: "Stop after 30 minutes" }).click();
      await expect(timer.getByText("Waits for Play, with 30:00 left.")).toBeVisible();
      await expect(page.getByRole("button", { name: "Timer, 30m left" })).toBeVisible();

      // Save it, change it, and get it back; also after a reload, with the theme.
      const mixes = await openSheet(page, /^Mixes/, "Saved mixes");
      await mixes.getByLabel("Mix name").fill("Evening");
      await mixes.getByRole("button", { name: "Save current mix" }).click();
      await closeSheet(mixes);
      const mix = await storedMix(page);
      await swipe(bar(page, "Pink noise level"), 80);
      expect(await storedMix(page)).not.toEqual(mix);
      await openSheet(page, /^Mixes/, "Saved mixes");
      await mixes.getByRole("button", { name: "Load Evening" }).click();
      await expect.poll(() => storedMix(page)).toEqual(mix);
      await page.reload();
      await expect(bars(page)).toHaveCount(3);
      expect(await storedMix(page)).toEqual(mix);
      await expect(page.getByRole("button", { name: "Timer, 30m left" })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    });

    test("holds twelve sounds, and no tap changes anything", async ({ page }) => {
      test.setTimeout(90_000);
      const names = SOUNDS.slice(0, 12);
      const sounds = Object.fromEntries(
        names.map(({ id }, i) => [id, { enabled: true, volume: 0.1 + i / 20 }]),
      );
      await start(page, theme, { masterVolume: 0.6, sounds });
      const { swipe, tap } = await touchscreen(page);
      await expect(bars(page)).toHaveCount(12);
      const mix = await storedMix(page);

      // It scrolls to the last one, which can be set there.
      const last = bar(page, `${names.at(-1).label} level`);
      const list = page.locator(".scroller");
      const top = await list.evaluate((element) => element.scrollTop);
      await swipe(bar(page, `${names[2].label} level`), 6, -120);
      await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBeGreaterThan(top);
      await last.scrollIntoViewIfNeeded();
      await atRest(last);
      expect(await storedMix(page)).toEqual(mix);

      // A sheet closes, and somebody goes on tapping where it was.
      const { width } = page.viewportSize();
      const area = await page.locator(".stage").boundingBox();
      const master = await page.locator(".master").boundingBox();
      for (const key of ["Mixes", "Add"]) {
        const sheet = await openSheet(page, key, key === "Add" ? "Sounds" : "Saved mixes");
        await sheet.getByRole("button", { name: "Close" }).click();
        for (let i = 0; i < 40; i++) {
          const x = 10 + ((i * 97) % (width - 20));
          // Not on the logo, which would open the themes.
          const y = area.y + 110 + ((i * 61) % (area.height - 120));
          await tap(x, i % 8 === 7 ? master.y + master.height - 8 : y);
          await page.waitForTimeout(25);
        }
        await page.waitForTimeout(800);
        expect(await storedMix(page)).toEqual(mix);
      }
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  });
}

test("changes the theme while it plays, without touching the sound", async ({ page }) => {
  await page.addInitScript(() => {
    window.audioCalls = [];
    const watch = (prototype, ...methods) => {
      for (const method of methods) {
        const original = prototype[method];
        prototype[method] = function (...args) {
          window.audioCalls.push(method);
          return original.apply(this, args);
        };
      }
    };
    watch(AudioNode.prototype, "connect", "disconnect");
    watch(AudioScheduledSourceNode.prototype, "start", "stop");
    watch(AudioContext.prototype, "suspend", "resume", "close");
    watch(AudioParam.prototype, "setTargetAtTime", "linearRampToValueAtTime", "setValueAtTime");
    const Original = AudioContext;
    window.AudioContext = class extends Original {
      constructor(...args) {
        super(...args);
        window.audioContexts = [...(window.audioContexts ?? []), this];
      }
    };
  });
  await start(page, "lantern", {
    sounds: {
      "pink-noise": { enabled: true, volume: 0.4 },
      "rain-spring-city": { enabled: true, volume: 0.3 },
    },
  });
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(() => playbackState(page)).toBe("playing");
  await page.waitForTimeout(3000); // the recording has loaded and faded in
  const mix = await storedMix(page);
  const time = () => page.evaluate(() => window.audioContexts[0].currentTime);
  const from = await time();
  await page.evaluate(() => (window.audioCalls = []));

  const themes = await openSheet(page, "Themes", "Themes");
  for (const { id, name } of [...THEMES.slice(1), THEMES[0], THEMES[1]]) {
    const choice = themes.getByRole("button", { name: new RegExp(`^${name}`) });
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
    await expect(choice).toBeFocused();
    await expect(page.locator("html")).toHaveAttribute("data-theme", id);
    await page.waitForTimeout(700);
  }
  expect(await page.evaluate(() => window.audioCalls)).toEqual([]);
  expect(await page.evaluate(() => window.audioContexts.map(({ state }) => state))).toEqual([
    "running",
  ]);
  expect(await time()).toBeGreaterThan(from + 2);
  expect(await playbackState(page)).toBe("playing");
  expect(await storedMix(page)).toEqual(mix);

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", THEMES[1].id);
  expect(await storedMix(page)).toEqual(mix);
});
