import { expect, test } from "@playwright/test";

/** On a wide screen the header names the blog between Tools and Pricing. */
test("the header names the blog between Tools and Pricing", async ({ page }) => {
  await page.goto("/");
  const items = page.getByRole("banner").getByRole("navigation").getByRole("link");

  await expect(items).toHaveText(["Tools", "Blog", "Pricing"]);
  await items.filter({ hasText: "Blog" }).click();
  await expect(page).toHaveURL(/\/guides\/$/);
  await expect(page.getByRole("link", { name: "Blog" }).first()).toHaveAttribute(
    "aria-current",
    "page",
  );
});
