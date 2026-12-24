import { expect, test } from "@playwright/test";

/**
 * The statement an author takes away from the AI-use page: reached from the
 * list of tools, written from what was ticked, and copied as it stands.
 */
test("the list of tools leads to the statement, below the header", async ({ page }) => {
  await page.goto("/features/");
  await page
    .getByRole("main")
    .getByRole("link", { name: /AI-use statement/ })
    .click();
  await expect(page).toHaveURL(/\/ai-use\/#statement$/);

  const heading = page.getByRole("heading", { name: "A statement for your manuscript" });
  await expect(heading).toBeInViewport();
  const header = await page.locator("header").first().boundingBox();
  await expect
    .poll(async () => (await heading.boundingBox())?.y ?? 0)
    .toBeGreaterThan((header?.y ?? 0) + (header?.height ?? 0));
});

test("both texts say what was ticked and are copied as they stand", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/ai-use/");
  const form = page.getByTestId("disclosure-form");
  const statement = form.getByTestId("disclosure-statement");
  const coverLetter = form.getByTestId("disclosure-cover-letter");

  // Every tick is the author's own claim, so none is made for them.
  await expect(form.getByRole("checkbox")).toHaveCount(7);
  await expect(form.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await expect(form.getByRole("button", { name: /Copy/ })).toHaveCount(0);
  await expect(form.getByText("Tick at least one tool.")).toHaveCount(2);

  await form.getByRole("checkbox", { name: "BibCheck" }).check();
  await expect(statement).toContainText("BibCheck was used");
  await expect(statement).toContainText("No language model works in BibCheck.");

  // The whole row answers, not only the box.
  await form.getByText("Found claims that need a source").click();
  await expect(statement).toContainText("a language model (Anthropic Claude) picked");
  await expect(coverLetter).toContainText("tools: BibCheck and Cite.");
  await expect(coverLetter).toContainText("(Anthropic Claude) works in Cite.");

  await form.getByLabel("Other AI tools you used").fill("Grammarly for grammar");
  for (const [text, name] of [
    [statement, "Copy For the manuscript"],
    [coverLetter, "Copy For the cover letter"],
  ] as const) {
    await expect(text).toContainText("Other AI tools used: Grammarly for grammar.");
    await form.getByRole("button", { name }).click();
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe(await text.textContent());
  }

  await form.getByRole("checkbox", { name: "Cite" }).uncheck();
  await expect(statement).not.toContainText("Claude");
});
