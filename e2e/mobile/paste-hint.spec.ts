import { expect, test } from "@playwright/test";

import { READING_MS } from "../support/reading";

test("a touch screen is not told about a key it does not have", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: READING_MS });
  await expect(page.getByTestId("drop-zone").locator("kbd")).toHaveCount(0);
});
