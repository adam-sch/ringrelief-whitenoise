import { expect, test } from "@playwright/test";
import { SOUNDS } from "../src/data/sounds";
import { THEMES } from "../src/themes/list";
import { atRest, collectProblems } from "./mixer";

/**
 * What only the finished picture can show: how bright the whole screen is, and whether every
 * word can be read over whatever the scene has drawn behind it.
 */

/** The app is used in a dark room: mean relative luminance of the whole screen, 0 to 1. */
const MEAN_MAX = 0.036;

/** Contrast of words, WCAG AA. */
const CONTRAST_MIN = 4.5;

/** The smallest side of anything to touch, px; half a pixel for rounding. */
const TOUCH_MIN = 43.5;

let problems;
test.beforeEach(({ page }) => {
  problems = collectProblems(page);
});
test.afterEach(() => {
  expect(problems).toEqual([]);
});

/** Hides the words, but nothing behind them. */
const NO_WORDS = `*, *::before, *::after, *::placeholder {
  color: transparent !important; -webkit-text-fill-color: transparent !important;
  text-shadow: none !important; caret-color: transparent !important; transition: none !important;
}`;

/** Every run of words on the screen: where it is, its color and how far it is faded. */
function findWords() {
  const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgba = (color) => {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const found = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent.trim();
    const element = walker.currentNode.parentElement;
    if (!text || element.closest("script, style, noscript, :disabled, [inert], .sr-only")) continue;
    if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const range = document.createRange();
    range.selectNodeContents(walker.currentNode);
    const box = range.getBoundingClientRect();
    let [left, top, right, bottom] = [box.left, box.top, box.right, box.bottom];
    let faded = 1;
    for (let up = element; up; up = up.parentElement) {
      const style = getComputedStyle(up);
      faded *= Number(style.opacity);
      if (style.overflowX === "visible" && style.overflowY === "visible") continue;
      const clip = up.getBoundingClientRect();
      [left, top] = [Math.max(left, clip.left), Math.max(top, clip.top)];
      [right, bottom] = [Math.min(right, clip.right), Math.min(bottom, clip.bottom)];
    }
    [left, top] = [Math.max(left, 0), Math.max(top, 0)];
    [right, bottom] = [Math.min(right, innerWidth), Math.min(bottom, innerHeight)];
    // Half hidden by the edge of the list, or only there for screen readers.
    if (right - left < 4 || bottom - top < box.height * 0.6 || box.height < 6) continue;
    // Something lies over it.
    const hit = document.elementsFromPoint((left + right) / 2, (top + bottom) / 2);
    const sheet = hit.find((it) => it.closest("[role=dialog]"))?.closest("[role=dialog]");
    if (sheet && !sheet.contains(element)) continue;
    const [r, g, b, a] = rgba(getComputedStyle(element).color);
    found.push({ text, left, top, right, bottom, ink: [r, g, b], alpha: a * faded });
  }
  return found;
}

/**
 * Measures two screenshots of the same screen, with and without its words, in an empty page.
 *
 * @returns {Promise<{ mean: number, words: { text: string, contrast: number }[] }>}
 */
async function measure(blank, withWords, without, words, width) {
  return blank.evaluate(
    async ([full, bare, found, width]) => {
      const LINEAR = Float64Array.from({ length: 256 }, (_, i) => {
        const v = i / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      const luminance = (r, g, b) =>
        0.2126 * LINEAR[Math.round(r)] +
        0.7152 * LINEAR[Math.round(g)] +
        0.0722 * LINEAR[Math.round(b)];
      const load = async (base64) => {
        const image = new Image();
        image.src = `data:image/png;base64,${base64}`;
        await image.decode();
        const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d");
        canvas.drawImage(image, 0, 0);
        return canvas.getImageData(0, 0, image.width, image.height);
      };
      const { data } = await load(full);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += luminance(data[i], data[i + 1], data[i + 2]);

      const behind = await load(bare);
      const scale = behind.width / width;
      const measured = found.map(({ text, left, top, right, bottom, ink, alpha }) => {
        const grounds = [];
        for (let y = Math.ceil(top * scale); y < Math.floor(bottom * scale); y++) {
          for (let x = Math.ceil(left * scale); x < Math.floor(right * scale); x++) {
            const at = (y * behind.width + x) * 4;
            const ground = [0, 1, 2].map((k) => behind.data[at + k]);
            const seen = ground.map((v, k) => ink[k] * alpha + v * (1 - alpha));
            const [one, two] = [luminance(...ground), luminance(...seen)];
            grounds.push((Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05));
          }
        }
        // A star or an edge behind a letter doesn't hide a word; a tenth of it might.
        grounds.sort((a, b) => a - b);
        return { text, contrast: grounds[Math.floor(grounds.length * 0.1)] };
      });
      return { mean: sum / (data.length / 4), words: measured };
    },
    [withWords.toString("base64"), without.toString("base64"), words, width],
  );
}

/** The first sound of every category, then the next ones. */
const MIXED = [
  ...SOUNDS.filter(({ category }, i) => SOUNDS.findIndex((s) => s.category === category) === i),
  ...SOUNDS,
].filter((sound, i, all) => all.indexOf(sound) === i);

for (const { id: theme, name } of THEMES) {
  for (const count of [0, 1, 5, 12]) {
    test(`${name} with ${count} sounds is dark and can be read`, async ({ page, context }) => {
      test.setTimeout(90_000);
      await page.emulateMedia({ reducedMotion: "reduce" }); // two pictures of the same moment
      const on = MIXED.slice(0, count);
      const levels = [0.46, 0.1, 0.95, 0.3, 0.7];
      await page.addInitScript(
        ([choice, mix]) => {
          localStorage.setItem("ringrelief:theme:v1", JSON.stringify(choice));
          localStorage.setItem("ringrelief:mixer:v1", JSON.stringify(mix));
        },
        [
          theme,
          {
            masterVolume: 0.7,
            sounds: Object.fromEntries(
              on.map(({ id }, i) => [id, { enabled: true, volume: levels[i % 5] }]),
            ),
          },
        ],
      );
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("data-scene", "on");
      const blank = await context.newPage();

      const check = async (state) => {
        await page.waitForTimeout(1200);
        const words = await page.evaluate(findWords);
        const full = await page.screenshot();
        const style = await page.addStyleTag({ content: NO_WORDS });
        const bare = await page.screenshot();
        await style.evaluate((element) => element.remove());
        const result = await measure(blank, full, bare, words, page.viewportSize().width);
        expect.soft(result.mean, `${state}: mean brightness`).toBeLessThan(MEAN_MAX);
        expect(result.words.length, `${state}: words found`).toBeGreaterThan(4);
        const hard = result.words.filter(({ contrast }) => !(contrast >= CONTRAST_MIN));
        expect.soft(hard, `${state}: words that are hard to read`).toEqual([]);

        const small = await page.evaluate((min) => {
          const all = document.querySelectorAll("button, a[href], input, [role=switch]");
          return [...all].flatMap((it) => {
            if (!it.checkVisibility({ visibilityProperty: true })) return [];
            if (it.closest("[inert], .sr-only")) return [];
            const { width, height } = it.getBoundingClientRect();
            if (width >= min && height >= min) return [];
            return [`${it.getAttribute("aria-label") ?? it.textContent}: ${width} x ${height}`];
          });
        }, TOUCH_MIN);
        expect.soft(small, `${state}: small to touch`).toEqual([]);
      };

      await check("paused");
      for (const sound of [on[0], on[2], on.at(-1)]) {
        if (!sound) continue;
        const slider = page.getByRole("slider", { name: `${sound.label} level`, exact: true });
        await slider.focus(); // in hand, as with a finger
        await slider.press("ArrowRight");
        await atRest(slider);
        await check(`${sound.label} in hand`);
      }
      await page.getByRole("button", { name: "Themes", exact: true }).click();
      await check("the themes are open");
    });
  }
}
