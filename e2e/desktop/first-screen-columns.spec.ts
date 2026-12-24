import { expect, test } from "@playwright/test";

/**
 * On a wide screen the first screen is two columns: the words on the left and
 * the drop zone, the largest object of the screen, on the right.
 */
test("the zone stands in the right-hand column beside the words", async ({ page }) => {
  await page.goto("/");
  const zone = page.getByTestId("drop-zone");
  await expect(zone).toBeVisible();

  const heading = await page.locator("h1").boundingBox();
  const lead = await page.locator(".first-lead").boundingBox();
  const box = await zone.boundingBox();
  const scout = await page.getByTestId("enter-scout").boundingBox();
  if (heading === null || lead === null || box === null || scout === null) {
    throw new Error("The first screen is not laid out");
  }

  expect(box.x).toBeGreaterThanOrEqual(heading.x + heading.width);
  expect(box.x).toBeGreaterThanOrEqual(lead.x + lead.width);
  // The mode buttons stand in the left column, under the lead.
  expect(scout.x + scout.width).toBeLessThanOrEqual(box.x);
  expect(scout.y).toBeGreaterThan(lead.y + lead.height - 1);
  // The zone is taller than the words beside it: it is the object of the screen.
  expect(box.height).toBeGreaterThan(scout.y + scout.height - heading.y);
});
