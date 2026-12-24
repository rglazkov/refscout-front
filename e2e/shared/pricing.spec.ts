import { expect, test } from "@playwright/test";

/**
 * The pricing page: what stays free, what will cost money later, and one way
 * into the product. Nothing is sold on it while everything is free.
 */
test("the page says what stays free and what will not, and leads into the product", async ({
  page,
}) => {
  await page.goto("/pricing/");
  const main = page.getByRole("main");

  await expect(main.getByRole("heading", { level: 1 })).toHaveText(
    "Free during the beta",
  );
  for (const title of ["What stays free", "What will cost money later"]) {
    const section = main.locator("section", {
      has: page.getByRole("heading", { level: 2, name: title }),
    });
    expect(await section.getByRole("listitem").count()).toBeGreaterThan(0);
  }

  await expect(main.getByText(/Connect Pro|\$/)).toHaveCount(0);

  await main.getByRole("link", { name: /^Start using/ }).click();
  await expect(page.getByTestId("drop-zone")).toBeVisible();
});
