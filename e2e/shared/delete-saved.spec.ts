import { expect, test, type Page } from "@playwright/test";

import { READING_MS } from "../support/reading";

// "Delete saved documents" stands in the footer while the browser holds a text
// of the person's, on every page, and is not there when it holds none.

/** The footer has drawn what arrives after the page, the bin's neighbour included. */
async function footerIsDrawn(page: Page) {
  await expect(page.locator("footer").getByTestId("report-problem")).toBeVisible({
    timeout: READING_MS,
  });
}

test("a first visit is offered nothing to delete", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: READING_MS });
  await footerIsDrawn(page);
  await expect(page.getByTestId("delete-saved")).toHaveCount(0);

  await page.goto("/privacy/");
  await footerIsDrawn(page);
  await expect(page.getByTestId("delete-saved")).toHaveCount(0);
});

test("the control comes with the first document and leaves with the last", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("A short draft with one claim.", "utf8"),
  });
  await expect(page.getByTestId("document-card")).toContainText("characters", {
    timeout: READING_MS,
  });
  await expect(page.getByTestId("delete-saved")).toBeVisible();

  // A page the working screen is not on answers from the same storage.
  await page.goto("/privacy/");
  await expect(page.getByTestId("delete-saved")).toBeVisible({ timeout: READING_MS });

  await page.getByTestId("delete-saved").click();
  await page.getByTestId("delete-saved-dialog").getByText("Delete everything").click();
  await footerIsDrawn(page);
  await expect(page.getByTestId("delete-saved")).toHaveCount(0);
});

test("a draft typed into the paste overlay can be deleted as well", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "No file? Paste your text" }).click();
  await page.getByRole("dialog").locator(".cm-content").click();
  await page.keyboard.type("An unfinished paragraph.");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(page.getByTestId("delete-saved")).toBeVisible();
});
