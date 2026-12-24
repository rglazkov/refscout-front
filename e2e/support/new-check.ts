import { expect, type Locator, type Page } from "@playwright/test";

import { READING_MS } from "./reading";

const MANUSCRIPT = `\\documentclass{article}
\\begin{document}
Dense retrieval is usually left to a frozen encoder.
\\bibliography{refs}
\\end{document}
`;

/** Drops one manuscript, runs the checks proposed for it and waits for the results. */
export async function finishCheck(page: Page, name: string): Promise<void> {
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

/**
 * Brings up the question "New check" asks. It asks only when a check is already
 * in the previous-check slot, so a first check is set aside before the second
 * one is finished and the button pressed again.
 */
export async function askBeforeNewCheck(page: Page): Promise<Locator> {
  await page.goto("/");
  await finishCheck(page, "first.tex");
  await page.getByTestId("new-check").click();
  await expect(page.getByTestId("previous-check")).toBeVisible();
  await finishCheck(page, "paper.tex");
  await page.getByTestId("new-check").click();
  const dialog = page.getByTestId("new-check-confirm");
  await expect(dialog).toBeVisible();
  return dialog;
}
