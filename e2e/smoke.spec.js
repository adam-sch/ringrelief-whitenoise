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
  await turnOn(page, "Light rain in a forest (Brazil)");
  await expect(page.getByRole("heading", { name: "On now (2)" })).toBeVisible();

  await page.getByRole("button", { name: "Play" }).click();
  expect((await loop).status()).toBe(200);
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect.poll(() => playbackState(page)).toBe("playing");

  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  await expect.poll(() => playbackState(page)).toBe("paused");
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
