import { expect, test, type Page } from "@playwright/test";

// The strip over a filled buffer names the key that pastes on the person's own
// keyboard: Command on Apple devices, Control everywhere else.

async function fillBuffer(page: Page) {
  await page.goto("/");
  await page.getByTestId("try-sample").click();
  await expect(page.getByTestId("drop-zone")).toHaveAttribute("data-compact", "");
}

test("on Windows and Linux the strip offers Ctrl+V", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "platform", { get: () => "Win32" });
  });
  await fillBuffer(page);
  await expect(page.getByTestId("drop-zone").locator("kbd")).toHaveText("Ctrl+V");
});

test("on a Mac the strip offers ⌘V", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "platform", { get: () => "MacIntel" });
    Object.defineProperty(Navigator.prototype, "userAgentData", { get: () => undefined });
  });
  await fillBuffer(page);
  await expect(page.getByTestId("drop-zone").locator("kbd")).toHaveText("⌘V");
});
