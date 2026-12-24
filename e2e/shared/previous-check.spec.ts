import { expect, test, type Page } from "@playwright/test";

import { READING_MS } from "../support/reading";

/**
 * "New check" sets the finished check aside instead of destroying it.
 *
 * The check goes into one slot - its documents with the edits made to them,
 * its results and its marks - and the empty first screen offers it back with
 * one press. Only the check already in the slot is ever deleted, and the
 * button asks before deleting it.
 */
const MANUSCRIPT = `\\documentclass{article}
\\begin{document}
Dense retrieval is usually left to a frozen encoder.
\\bibliography{refs}
\\end{document}
`;

async function check(page: Page, name: string): Promise<void> {
  await page.getByTestId("file-input").setInputFiles({
    name,
    mimeType: "text/plain",
    buffer: Buffer.from(MANUSCRIPT, "utf8"),
  });
  await expect(page.getByTestId("document-card").filter({ hasText: name })).toContainText(
    "characters",
    { timeout: READING_MS },
  );
  await page.getByTestId("run").click();
  await expect(page.getByTestId("results-totals")).toBeVisible({ timeout: 15_000 });
}

test("a finished check comes back from the first screen, with its edits, after a reload", async ({
  page,
}) => {
  await page.goto("/");
  await check(page, "paper.tex");
  const cards = await page.getByTestId("check-card").count();
  expect(cards).toBeGreaterThan(0);

  // An edit made on the results screen belongs to the check.
  await page.getByTestId("document-name-open").click();
  await expect(page.getByTestId("editor")).toBeVisible({ timeout: READING_MS });
  await page.getByTestId("editor").getByRole("textbox").click();
  await page.keyboard.type("A sentence added by hand. ");
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();

  // The slot is empty, so there is nothing to ask about.
  await page.getByTestId("new-check").click();
  await expect(page.getByTestId("new-check-confirm")).toHaveCount(0);
  await expect(page.getByTestId("drop-zone")).toBeVisible();

  const row = page.getByTestId("previous-check");
  await expect(row).toContainText("paper.tex");

  await page.reload();
  await expect(row).toContainText("paper.tex", { timeout: READING_MS });
  await row.click();

  await expect(page.getByTestId("results-totals")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("check-card")).toHaveCount(cards);
  await expect(page.getByTestId("previous-check")).toHaveCount(0);

  await page.getByTestId("document-name-open").click();
  await expect(page.getByTestId("editor")).toContainText("A sentence added by hand.", {
    timeout: READING_MS,
  });
});

test("the next new check asks before deleting the one in the slot", async ({ page }) => {
  await page.goto("/");
  await check(page, "first.tex");
  await page.getByTestId("new-check").click();
  await expect(page.getByTestId("previous-check")).toContainText("first.tex");

  await check(page, "second.tex");
  await page.getByTestId("new-check").click();

  // The question names the check it deletes.
  const dialog = page.getByTestId("new-check-confirm");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("first.tex");
  await dialog.getByRole("button", { name: "Delete it and start a new check" }).click();

  const row = page.getByTestId("previous-check");
  await expect(row).toContainText("second.tex");
  await expect(row).not.toContainText("first.tex");

  // Deleted from the browser, not only from the screen.
  await page.reload();
  await expect(row).toContainText("second.tex");
  await expect(row).not.toContainText("first.tex");
});
