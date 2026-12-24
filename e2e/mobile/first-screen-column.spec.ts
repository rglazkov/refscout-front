import { expect, test } from "@playwright/test";

/**
 * On a narrow screen the first screen is one column in the order of the
 * markup: the heading, the lead, the drop zone, and the two mode buttons under
 * the zone, sharing a row.
 */
test("the zone stands under the words, and the modes under the zone", async ({
  page,
}) => {
  await page.goto("/");
  const zone = page.getByTestId("drop-zone");
  await expect(zone).toBeVisible();

  const lead = await page.locator(".first-lead").boundingBox();
  const box = await zone.boundingBox();
  const scout = await page.getByTestId("enter-scout").boundingBox();
  const diff = await page.getByTestId("enter-diff").boundingBox();
  if (lead === null || box === null || scout === null || diff === null) {
    throw new Error("The first screen is not laid out");
  }

  expect(box.y).toBeGreaterThanOrEqual(lead.y + lead.height);
  expect(scout.y).toBeGreaterThanOrEqual(box.y + box.height);
  expect(Math.abs(scout.y - diff.y)).toBeLessThan(1);

  // Nothing of the screen runs past the edge of the phone.
  const width = page.viewportSize()?.width ?? 0;
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  expect(diff.x + diff.width).toBeLessThanOrEqual(width);
});
