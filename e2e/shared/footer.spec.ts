import { expect, test, type Page } from "@playwright/test";

import { READING_MS } from "../support/reading";

/**
 * Part of the footer arrives after the page: the switch for the automatic
 * reports, the way to report a problem, and - for somebody whose browser holds
 * a text - the way to delete it. None of it may move what was already there,
 * because the links stand in the same row and a press aimed at one of them
 * would land beside it.
 */

/** Where everything the page was served with stands, from the top of the page. */
async function places(page: Page): Promise<Record<string, number[]>> {
  return page.evaluate(() => {
    const footer = document.querySelector("footer");
    if (footer === null) throw new Error("the page has no footer");
    const found: Record<string, number[]> = {};
    for (const link of footer.querySelectorAll("a")) {
      const box = link.getBoundingClientRect();
      found[link.textContent ?? ""] = [
        Math.round(box.left),
        Math.round(box.top + window.scrollY),
      ];
    }
    return found;
  });
}

/** Holds back every script, so the page can be looked at as it was served. */
async function holdScripts(page: Page): Promise<() => void> {
  let release = (): void => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/*.js", async (route) => {
    await released;
    await route.continue();
  });
  return () => {
    release();
  };
}

const height = (page: Page): Promise<number> =>
  page.evaluate(() => document.querySelector("footer")?.offsetHeight ?? 0);

test("what arrives in the footer moves nothing that was there", async ({ page }) => {
  const release = await holdScripts(page);
  await page.goto("/privacy/", { waitUntil: "commit" });
  await expect(page.locator("footer a").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await expect(page.getByTestId("report-problem")).toHaveCount(0);
  const before = await places(page);
  const servedHeight = await height(page);
  expect(Object.keys(before).length).toBeGreaterThan(0);

  release();
  await expect(page.getByTestId("report-problem")).toBeVisible({ timeout: READING_MS });
  await expect(page.getByTestId("collection-switch")).toBeVisible();
  expect(await places(page)).toEqual(before);
  expect(await height(page)).toBe(servedHeight);
});

test("the way to delete saved documents moves nothing either", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("A short draft with one claim.", "utf8"),
  });
  await expect(page.getByTestId("document-card")).toContainText("characters", {
    timeout: READING_MS,
  });
  await expect(page.getByTestId("delete-saved")).toBeVisible();

  await page.goto("/privacy/");
  const bin = page.getByTestId("delete-saved");
  await expect(bin).toBeVisible({ timeout: READING_MS });
  await expect(page.getByTestId("report-problem")).toBeVisible();
  const withIt = await places(page);
  // Taken out of the row, which is the footer as it was a moment before the
  // storage answered.
  await bin.evaluate((node) => {
    node.setAttribute("hidden", "");
  });
  expect(withIt).toEqual(await places(page));
});
