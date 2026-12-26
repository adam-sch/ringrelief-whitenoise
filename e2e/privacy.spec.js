import { expect, test } from "@playwright/test";
import { openSheet, playbackState, turnOn } from "./mixer";

/**
 * What the app may say about privacy rests on this: it talks to nobody but the server it came
 * from, sets no cookies, and keeps what it stores on the device under its own names.
 */
test("talks to nobody else, and stores only its own settings on the device", async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  const others = new Set();
  const sent = [];
  // The context also sees what the service worker asks for.
  context.on("request", (request) => {
    const { origin, protocol } = new URL(request.url());
    if (protocol === "data:" || protocol === "blob:") return;
    if (origin !== new URL(page.url()).origin && page.url() !== "about:blank") others.add(origin);
    if (request.method() !== "GET") sent.push(`${request.method()} ${request.url()}`);
  });
  await page.goto("/");
  await turnOn(page, "Pink noise", "Calm seawash");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(() => playbackState(page)).toBe("playing");
  const mixes = await openSheet(page, /^Mixes/, "Saved mixes");
  await mixes.getByLabel("Mix name").fill("Evening");
  await mixes.getByRole("button", { name: "Save current mix" }).click();
  await openSheet(page, /^Timer/, "Sleep timer");
  await expect(page.locator("html")).toHaveAttribute("data-offline", "ready", { timeout: 60_000 });

  expect([...others]).toEqual([]);
  expect(sent).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  const stored = await page.evaluate(async () => ({
    keys: [...Object.keys(localStorage), ...Object.keys(sessionStorage)],
    databases: (await indexedDB.databases()).map(({ name }) => name),
    caches: await caches.keys(),
  }));
  expect(stored.keys.filter((key) => !key.startsWith("ringrelief:"))).toEqual([]);
  expect(stored.databases).toEqual([]);
  expect(stored.caches.filter((name) => !name.startsWith("ringrelief"))).toEqual([]);
});
