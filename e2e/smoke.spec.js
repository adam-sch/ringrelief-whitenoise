import { expect, test } from "@playwright/test";
import { bars, closeSheet, collectProblems, openSheet, playbackState, turnOn } from "./mixer";

let problems;
test.beforeEach(({ page }) => {
  problems = collectProblems(page);
});
test.afterEach(() => {
  expect(problems).toEqual([]);
});

test("loads with the mixer, and credits a recording in its details", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "ringrelief", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  await expect(page.getByText("No sounds are on.")).toBeVisible();

  const sounds = await openSheet(page, "Add", "Sounds");
  await sounds.getByRole("button", { name: "Ocean", exact: true }).click();
  const ocean = page.getByRole("dialog", { name: "Ocean" });
  await ocean.getByRole("button", { name: "Details of Calm seawash" }).click();
  await expect(ocean.getByRole("link", { name: /^CC/ })).toBeInViewport();
});

test("makes sound with one tap in an app that was never opened before", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Play", exact: true }).tap();
  await expect.poll(() => playbackState(page)).toBe("playing");
  await expect(page.getByRole("slider", { name: "Pink noise level", exact: true })).toBeAttached();
});

test("opens the sounds on a phone with a few categories, the rest behind More", async ({
  page,
}) => {
  await page.goto("/");
  await turnOn(page, "Cat purring loudly");
  const sounds = await openSheet(page, "Add", "Sounds");
  const categories = sounds.getByRole("group", { name: "Category" }).getByRole("button");
  await expect(categories.filter({ hasText: "Rain" })).toBeInViewport({ ratio: 1 });
  await expect(categories.filter({ hasText: "Heartbeat" })).toBeHidden();
  await expect(categories.filter({ hasText: "Purring" })).toBeVisible(); // one of them is on

  await categories.filter({ hasText: "More" }).tap();
  await expect(categories.filter({ hasText: "Heartbeat" })).toBeVisible();
  await closeSheet(sounds);
  await openSheet(page, "Add", "Sounds");
  await expect(categories.filter({ hasText: "Heartbeat" })).toBeHidden();
});

test("plays generated noise and a recording", async ({ page }) => {
  await page.goto("/");
  const loop = page.waitForResponse((response) => response.url().includes("/sounds/"));
  await turnOn(page, "Pink noise", "Steady spring rain in a city");
  await expect(bars(page)).toHaveCount(2);

  await page.getByRole("button", { name: "Play" }).click();
  expect((await loop).status()).toBe(200);
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect.poll(() => playbackState(page)).toBe("playing");

  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  await expect.poll(() => playbackState(page)).toBe("paused");
});

test("browses every sound in the panel", async ({ page }) => {
  const name = "Night insects (Lebanon)";
  await page.goto("/");
  const sounds = await openSheet(page, "Add", "Sounds");
  const row = page.getByRole("switch", { name });
  await expect(row).toBeHidden(); // it opens on the categories

  await sounds.getByRole("searchbox", { name: "Search sounds" }).fill("lebanon");
  await row.click();
  await expect(row).toBeChecked();
  await sounds.getByRole("button", { name: `Details of ${name}` }).click();
  await sounds.getByRole("button", { name: `Star ${name}` }).click();
  await closeSheet(sounds);
  await expect(bars(page)).toHaveCount(1);

  // Starred, so it is among those after a reload even though it's off by then.
  await bars(page).locator("..").first().click();
  await page.getByRole("button", { name: "Detail", exact: true }).click();
  await page.getByRole("button", { name: `Turn off ${name}` }).click();
  await page.reload();
  await expect(page.getByText("No sounds are on.")).toBeVisible();
  await openSheet(page, "Add", "Sounds");
  await sounds.getByRole("button", { name: "Starred" }).click();
  await expect(row).toBeVisible();
  await expect(row).not.toBeChecked();
});

test("keeps settings and saved mixes across a reload", async ({ page }) => {
  await page.goto("/");
  await turnOn(page, "Brown noise");
  const mixes = await openSheet(page, "Mixes", "Saved mixes");
  await mixes.getByLabel("Mix name").fill("Evening");
  await mixes.getByRole("button", { name: "Save current mix" }).click();
  await expect(mixes.getByRole("button", { name: "Load Evening" })).toBeVisible();

  await page.reload();
  await expect(bars(page)).toHaveCount(1);
  await expect(page.getByRole("slider", { name: "Brown noise level", exact: true })).toBeVisible();
  await openSheet(page, "Mixes", "Saved mixes");
  await expect(mixes.getByRole("button", { name: "Load Evening" })).toBeVisible();
});

test("opens a shared mix link in another browser", async ({ page, context, browser }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await turnOn(page, "White noise", "Pure tone");
  const mixes = await openSheet(page, "Mixes", "Saved mixes");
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
  await expect(bars(otherPage)).toHaveCount(2);
  await expect(otherPage).toHaveURL(/\/$/);
  await other.close();
});

test("works offline after the first visit", async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-offline", "ready", { timeout: 90_000 });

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

  // Every theme is there as well, and is kept.
  const themes = await openSheet(page, "Themes", "Themes");
  for (const name of ["Water", "Timber"]) {
    await themes.getByRole("button", { name: new RegExp(`^${name}`) }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", name.toLowerCase());
    await expect(page.locator("html")).toHaveAttribute("data-scene", "on");
  }
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "timber");
  await expect(bars(page)).toHaveCount(2);
});
