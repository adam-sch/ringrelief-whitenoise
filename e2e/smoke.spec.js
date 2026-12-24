import { expect, test } from "@playwright/test";

/** Page errors and console errors seen during the test; any of them fails it. */
let problems;

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    // The offline test fetches a file on purpose that can't load.
    if (message.type() === "error" && !message.location().url.includes("/not-saved-")) {
      problems.push(message.text());
    }
  });
});

test.afterEach(() => {
  expect(problems).toEqual([]);
});

/** Opens a panel with its button on the home screen. */
async function openPanel(page, key, title) {
  await page.getByRole("button", { name: key, exact: true }).click();
  const panel = page.getByRole("dialog", { name: title });
  await expect(panel).toBeVisible();
  return panel;
}

/** Goes back to the home screen and waits until the panel is gone. */
async function closePanel(panel) {
  await panel.getByRole("button", { name: "Back to Mix" }).click();
  await expect(panel).toBeHidden();
}

/** Turns sounds on in the Sounds panel, then closes it. */
async function turnOn(page, ...names) {
  const panel = await openPanel(page, "Sounds", "Sounds");
  for (const name of names) {
    await panel.getByRole("searchbox", { name: "Search sounds" }).fill(name);
    const row = panel.getByRole("switch", { name, exact: true });
    await row.click();
    await expect(row).toBeChecked();
  }
  await closePanel(panel);
}

/** The threads of the sounds that are on. */
const threads = (page) =>
  page.getByRole("list", { name: "Sounds that are on" }).getByRole("slider");

const playbackState = (page) => page.evaluate(() => navigator.mediaSession.playbackState);

test("loads with the mixer, and credits a recording in its details", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "ringrelief", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  await expect(page.getByText("No sounds are on.")).toBeVisible();

  const sounds = await openPanel(page, "Sounds", "Sounds");
  await sounds.getByRole("button", { name: "Ocean", exact: true }).click();
  const ocean = page.getByRole("dialog", { name: "Ocean" });
  await ocean.getByRole("button", { name: "Details of Calm seawash" }).click();
  await expect(ocean.getByRole("link", { name: /^CC/ })).toBeInViewport();
});

test("plays generated noise and a recording", async ({ page }) => {
  await page.goto("/");
  const loop = page.waitForResponse((response) => response.url().includes("/sounds/"));
  await turnOn(page, "Pink noise", "Steady spring rain in a city");
  await expect(threads(page)).toHaveCount(2);

  await page.getByRole("button", { name: "Play" }).click();
  expect((await loop).status()).toBe(200);
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect.poll(() => playbackState(page)).toBe("playing");

  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  await expect.poll(() => playbackState(page)).toBe("paused");
});

test("sliders move by the distance dragged, and swiping up over one leaves it alone", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await turnOn(page, "Pink noise");
  const { width } = page.viewportSize();
  const instrument = page.getByRole("region", { name: "In hand" });
  // By its place in the page, as it can't be found by its role while another screen is open.
  const thread = page.locator("[data-thread=pink-noise]");
  const rail = instrument.locator(".rail");
  const fineScale = instrument.getByRole("slider").locator("..");

  /** Waits until it has come to its place, then checks that it is as wide as the screen. */
  async function expectFullWidth(track) {
    let last;
    await expect
      .poll(async () => {
        const before = last;
        last = await track.boundingBox();
        return before !== undefined && before.y === last.y;
      })
      .toBe(true);
    expect(last.x).toBeCloseTo(0, 0);
    expect(last.width).toBeCloseTo(width, 0);
  }

  // Real touches, so the browser decides between scrolling and dragging as on a phone.
  const touchscreen = await context.newCDPSession(page);
  async function swipe(track, dx, dy) {
    const box = await track.boundingBox();
    const start = { x: width / 2 - dx / 2, y: box.y + box.height / 2 };
    const send = (type, touchPoints) =>
      touchscreen.send("Input.dispatchTouchEvent", { type, touchPoints });
    await send("touchStart", [start]);
    for (let step = 1; step <= 10; step++) {
      const at = { x: start.x + (dx * step) / 10, y: start.y + (dy * step) / 10 };
      await send("touchMove", [at]);
    }
    await send("touchEnd", []);
  }
  async function swipeUpAndDown(track) {
    const before = await value();
    await swipe(track, 12, -200);
    await swipe(track, 12, 200);
    await page.waitForTimeout(500); // long enough for a change to show
    expect(await value()).toBe(before);
  }
  const value = async () => Number(await thread.locator("input").inputValue());
  const start = await value();

  await expectFullWidth(thread);
  await swipeUpAndDown(thread);
  await expect(instrument).toBeHidden();

  // One movement from the home screen: it opens the sound and sets it.
  await swipe(thread, width / 4, 0);
  await expect(instrument).toBeVisible();
  await expect.poll(value).toBeGreaterThan(start + 15);
  const afterThread = await value();
  expect(afterThread).toBeLessThan(start + 30);

  await expectFullWidth(rail);
  await swipe(rail, -width / 4, 0);
  await expect.poll(value).toBeLessThan(afterThread - 15);
  const afterRail = await value();
  expect(afterRail).toBeGreaterThan(afterThread - 30);

  // The same distance on the fine scale is a small part of that.
  await expectFullWidth(fineScale);
  await swipe(fineScale, width / 4, 0);
  await expect.poll(value).not.toBe(afterRail);
  const afterFine = await value();
  expect(Math.abs(afterFine - afterRail)).toBeLessThan(8);

  await swipeUpAndDown(rail);
  await swipeUpAndDown(fineScale);

  await page.getByRole("button", { name: "Back to Mix" }).click();
  await expect(instrument).toBeHidden();
  expect(await value()).toBe(afterFine);

  const screen = await page.evaluate(() => {
    window.scrollTo(0, 500);
    const { scrollHeight, scrollWidth, clientHeight, clientWidth } = document.documentElement;
    return {
      y: window.scrollY,
      tall: scrollHeight > clientHeight,
      wide: scrollWidth > clientWidth,
    };
  });
  expect(screen).toEqual({ y: 0, tall: false, wide: false });
});

test("browses every sound in the panel", async ({ page }) => {
  const name = "Night insects (Lebanon)";
  await page.goto("/");
  const sounds = await openPanel(page, "Sounds", "Sounds");
  const row = page.getByRole("switch", { name });
  await expect(row).toBeHidden(); // it opens on the categories

  await sounds.getByRole("searchbox", { name: "Search sounds" }).fill("lebanon");
  await row.click();
  await expect(row).toBeChecked();
  await sounds.getByRole("button", { name: `Details of ${name}` }).click();
  await sounds.getByRole("button", { name: `Star ${name}` }).click();
  await closePanel(sounds);
  await expect(threads(page)).toHaveCount(1);

  // Starred, so it is among those after a reload even though it's off by then.
  await threads(page).locator("..").click();
  await page.getByRole("button", { name: "Detail", exact: true }).click();
  await page.getByRole("button", { name: `Turn off ${name}` }).click();
  await page.reload();
  await expect(page.getByText("No sounds are on.")).toBeVisible();
  await openPanel(page, "Sounds", "Sounds");
  await sounds.getByRole("button", { name: "Starred" }).click();
  await expect(row).toBeVisible();
  await expect(row).not.toBeChecked();
});

test("keeps settings and saved mixes across a reload", async ({ page }) => {
  await page.goto("/");
  await turnOn(page, "Brown noise");
  const mixes = await openPanel(page, "Mixes", "Saved mixes");
  await mixes.getByLabel("Mix name").fill("Evening");
  await mixes.getByRole("button", { name: "Save current mix" }).click();
  await expect(mixes.getByRole("button", { name: "Load Evening" })).toBeVisible();

  await page.reload();
  await expect(threads(page)).toHaveCount(1);
  await expect(page.getByRole("slider", { name: "Brown noise level", exact: true })).toBeVisible();
  await openPanel(page, "Mixes", "Saved mixes");
  await expect(mixes.getByRole("button", { name: "Load Evening" })).toBeVisible();
});

test("opens a shared mix link in another browser", async ({ page, context, browser }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await turnOn(page, "White noise", "Pure tone");
  const mixes = await openPanel(page, "Mixes", "Saved mixes");
  await mixes.getByRole("button", { name: "Copy link to current mix" }).click();
  await expect(mixes.getByText(/^Link copied/)).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain("#mix=");

  // A fresh context has no saved settings, like another device.
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await otherPage.goto(link);
  const banner = otherPage.getByRole("region", { name: "Shared mix" });
  await banner.getByRole("button", { name: "Load it" }).click();
  await expect(threads(otherPage)).toHaveCount(2);
  await expect(otherPage).toHaveURL(/\/$/);
  await other.close();
});

test("works offline after the first visit", async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await expect(page.getByText("Works offline")).toBeVisible({ timeout: 90_000 });

  await context.setOffline(true);
  // Something never saved must fail, which proves the network is really gone.
  const uncached = await page.evaluate(() =>
    fetch(`/not-saved-${Math.random()}`).then(
      (response) => response.status,
      () => "failed",
    ),
  );
  expect(uncached).toBe("failed");

  await page.reload();
  await expect(page.getByRole("heading", { name: "ringrelief", level: 1 })).toBeVisible();
  await turnOn(page, "Pink noise", "Ocean waves");
  await page.getByRole("button", { name: "Play" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect.poll(() => playbackState(page)).toBe("playing");
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(0);
});
