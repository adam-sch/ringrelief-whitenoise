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

/** Turns a sound on by its chip in the Sounds list. */
async function turnOn(page, name) {
  await page
    .getByRole("region", { name: "Sounds" })
    .getByRole("button", { name, exact: true })
    .click();
}

const playbackState = (page) => page.evaluate(() => navigator.mediaSession.playbackState);

test("loads with the mixer and credits", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "ringrelief", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "On now (0)" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sound credits" })).toBeVisible();
});

test("plays generated noise and a recording", async ({ page }) => {
  await page.goto("/");
  const loop = page.waitForResponse((response) => response.url().includes("/sounds/"));
  await turnOn(page, "Pink noise");
  await turnOn(page, "Steady spring rain in a city");
  await expect(page.getByRole("heading", { name: "On now (2)" })).toBeVisible();

  await page.getByRole("button", { name: "Play" }).click();
  expect((await loop).status()).toBe(200);
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect.poll(() => playbackState(page)).toBe("playing");

  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  await expect.poll(() => playbackState(page)).toBe("paused");
});

test("sliders move by the distance dragged, and scrolling over one leaves it alone", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await turnOn(page, "Pink noise");
  const volume = page
    .getByRole("region", { name: "Pink noise" })
    .getByRole("slider", { name: "Volume" });
  const track = volume.locator("..");
  await track.scrollIntoViewIfNeeded();
  const { width } = page.viewportSize();
  expect(await track.boundingBox()).toMatchObject({ x: 0, width });

  // Real touches, so the browser decides between scrolling and dragging as on a phone.
  const touchscreen = await context.newCDPSession(page);
  async function swipe(dx, dy, beforeLifting = async () => {}) {
    const box = await track.boundingBox();
    const start = { x: width / 4, y: box.y + box.height / 2 };
    const send = (type, touchPoints) =>
      touchscreen.send("Input.dispatchTouchEvent", { type, touchPoints });
    await send("touchStart", [start]);
    for (let step = 1; step <= 10; step++) {
      const at = { x: start.x + (dx * step) / 10, y: start.y + (dy * step) / 10 };
      await send("touchMove", [at]);
    }
    await beforeLifting();
    await send("touchEnd", []);
  }
  const level = async () => Number(await volume.inputValue());

  await swipe(width / 4, 0);
  await expect.poll(level).toBeGreaterThan(65);
  expect(await level()).toBeLessThan(80);

  await swipe(-width / 8, 0, () => expect(page.getByText("10× finer")).toBeVisible());
  await expect(page.getByText("10× finer")).toBeHidden();

  const before = await level();
  const scrollY = () => page.evaluate(() => window.scrollY);
  const scrolledFrom = await scrollY();
  await swipe(12, -200);
  await expect.poll(scrollY).toBeGreaterThan(scrolledFrom);
  expect(await level()).toBe(before);
});

test("browses every sound in the sheet", async ({ page }) => {
  await page.goto("/");
  const night = page.getByRole("group", { name: /Crickets and night insects/ });
  await night.getByRole("button", { name: /more Crickets and night insects sounds/ }).click();
  const sheet = page.getByRole("dialog", { name: "All sounds" });
  await expect(sheet).toBeVisible();

  await sheet.getByRole("searchbox", { name: "Search sounds" }).fill("lebanon");
  await sheet.getByRole("switch", { name: "Night insects (Lebanon)" }).click();
  await sheet
    .getByRole("button", { name: "Show Night insects (Lebanon) on the main screen" })
    .click();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(sheet).toBeHidden();

  await expect(night.getByRole("button", { name: "Night insects (Lebanon)" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("heading", { name: "On now (1)" })).toBeVisible();
  // Starred, so it stays on the main screen after a reload even though it's off by then.
  await page.getByRole("button", { name: "Turn off Night insects (Lebanon)" }).click();
  await page.reload();
  await expect(night.getByRole("button", { name: "Night insects (Lebanon)" })).toBeVisible();
});

test("keeps settings and saved mixes across a reload", async ({ page }) => {
  await page.goto("/");
  await turnOn(page, "Brown noise");
  await page.getByLabel("Mix name").fill("Evening");
  await page.getByRole("button", { name: "Save current mix" }).click();

  await page.reload();
  await expect(page.getByRole("heading", { name: "On now (1)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Load Evening" })).toBeVisible();
});

test("opens a shared mix link in another browser", async ({ page, context, browser }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await turnOn(page, "White noise");
  await turnOn(page, "Pure tone");
  await page.getByRole("button", { name: "Copy link to current mix" }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain("#mix=");

  // A fresh context has no saved settings, like another device.
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await otherPage.goto(link);
  const banner = otherPage.getByRole("region", { name: "Shared mix" });
  await banner.getByRole("button", { name: "Load it" }).click();
  await expect(otherPage.getByRole("heading", { name: "On now (2)" })).toBeVisible();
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
  await turnOn(page, "Pink noise");
  await turnOn(page, "Ocean waves");
  await page.getByRole("button", { name: "Play" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect.poll(() => playbackState(page)).toBe("playing");
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(0);
});
