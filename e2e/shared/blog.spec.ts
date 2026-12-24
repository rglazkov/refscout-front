import { expect, test } from "@playwright/test";

/**
 * The blog is reached from every page: the footer's first link leads to the
 * list at /guides/, which keeps the address the old site gave it, and the list
 * is a page of the site with its own title in the tab.
 */
test("the footer leads to the blog, which keeps its old address", async ({ page }) => {
  await page.goto("/pricing/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Blog" }).click();

  await expect(page).toHaveURL(/\/guides\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Blog" })).toBeVisible();
  await expect(page).toHaveTitle(/^Blog — /);
});

/**
 * Every place a post appears in is laid out from its file, so the same post has
 * to be found in all of them: first in the list, first on the home page, and
 * opened from there with its title on its cover and other posts after it.
 */
test("the latest post opens the list and the home page, and leads to others", async ({
  page,
}) => {
  await page.goto("/guides/");
  const latest = page.getByRole("main").getByRole("listitem").first();
  const title = await latest.getByRole("heading").innerText();

  await page.goto("/");
  const strip = page.getByRole("region", { name: "From the blog" });
  await expect(strip.getByRole("listitem")).toHaveCount(3);
  await strip.getByRole("listitem").first().getByRole("link", { name: title }).click();

  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  const next = page.getByRole("region", { name: "Read next" });
  await expect(next.getByRole("link")).toHaveCount(3);
  await expect(next.getByRole("link", { name: title })).toHaveCount(0);
});

/** The covers are as wide as the page lets them be, and never wider. */
test("no page of the blog scrolls sideways", async ({ page }) => {
  for (const path of [
    "/guides/",
    "/guides/bibtex-checkers-compared/",
    "/guides/why-ai-hallucinates-citations/",
  ]) {
    await page.goto(path);
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(over, path).toBeLessThanOrEqual(0);
  }
});

/**
 * A post opens from the list, and it also answers at the .html address it was
 * first published under: search results and other people's pages link there.
 */
test("a post opens from the list and at its first address", async ({ page }) => {
  const title = "LaTeX acronyms: glossaries, acronym or acro?";
  await page.goto("/guides/");
  await page.getByRole("main").getByRole("link", { name: title }).click();
  await expect(page).toHaveURL(/\/guides\/latex-acronyms\/$/);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();

  await page.goto("/guides/latex-acronyms.html");
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/guides\/latex-acronyms\/$/,
  );
});
