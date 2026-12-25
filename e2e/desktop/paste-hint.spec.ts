import { expect, test, type Page } from "@playwright/test";

import { READING_MS } from "../support/reading";

// The drop zone names the key that pastes on the person's own keyboard: Command
// on a Mac, Control everywhere else. It says so on the empty screen and in the
// strip over a filled buffer, and only where pressing the key does something.

async function keyboardOf(page: Page, platform: string, touchPoints = 0) {
  await page.addInitScript(
    ([name, touches]) => {
      const reads = (key: string, value: unknown) =>
        Object.defineProperty(Navigator.prototype, key, { get: () => value });
      reads("platform", name);
      reads("userAgentData", undefined);
      reads("maxTouchPoints", touches);
    },
    [platform, touchPoints] as const,
  );
}

const zoneOf = (page: Page) => page.getByTestId("drop-zone");

async function fillBuffer(page: Page) {
  await page.getByTestId("try-sample").click();
  await expect(zoneOf(page)).toHaveAttribute("data-compact", "", { timeout: READING_MS });
}

for (const [platform, key] of [
  ["Win32", "Ctrl+V"],
  ["Linux x86_64", "Ctrl+V"],
  ["MacIntel", "⌘V"],
] as const) {
  test(`on ${platform} the zone offers ${key}, empty and as a strip`, async ({
    page,
  }) => {
    await keyboardOf(page, platform);
    await page.goto("/");
    await expect(zoneOf(page).locator("kbd")).toHaveText(key);
    await expect(zoneOf(page).locator("kbd")).toBeVisible();
    await fillBuffer(page);
    await expect(zoneOf(page).locator("kbd")).toHaveText(key);
  });
}

test("the key does what the hint says", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await expect(zoneOf(page).locator("kbd")).toBeVisible();
  await page.evaluate(() => navigator.clipboard.writeText("A paragraph to check."));
  await page.keyboard.press("ControlOrMeta+V");
  await expect(page.getByRole("dialog").locator(".cm-content")).toContainText(
    "A paragraph to check.",
  );
});

test("an iPad is not told about a key its browser does not deliver", async ({ page }) => {
  await keyboardOf(page, "MacIntel", 5);
  await page.goto("/");
  await expect(zoneOf(page)).toBeVisible({ timeout: READING_MS });
  await expect(zoneOf(page).locator("kbd")).toHaveCount(0);
  await fillBuffer(page);
  await expect(zoneOf(page).locator("kbd")).toHaveCount(0);
});
