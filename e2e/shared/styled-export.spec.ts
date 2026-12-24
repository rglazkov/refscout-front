import { expect, test, type Download, type Page } from "@playwright/test";

import { READING_MS } from "../support/reading";

/**
 * A bibliography downloaded from the editor set in a citation style, and as
 * CSL-JSON. The styles are formatted in the parse worker, which fetches the
 * style engine and the one style file only when a style is chosen - so this is
 * also the check that those chunks start in a real browser.
 */
const BIB = `@article{smith2020,
  author = {Smith, John and M\u00fcller, J\u00f6rg},
  title = {Measured at 10\u00a0nm with \u03b1},
  journal = {Nature},
  volume = {580},
  pages = {123--130},
  year = {2020}
}
`;

async function openBibliography(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles({
    name: "refs.bib",
    mimeType: "text/plain",
    buffer: Buffer.from(BIB, "utf8"),
  });
  await expect(page.getByTestId("document-card")).toContainText("characters", {
    timeout: READING_MS,
  });
  await page.getByRole("button", { name: "refs.bib", exact: true }).click();
  await page.getByTestId("download-document").click();
}

async function bytesOf(download: Download): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

test("a bibliography is saved set in APA, as text and as Word", async ({ page }) => {
  await openBibliography(page);
  await expect(page.getByRole("heading", { name: "Formatted list" })).toBeVisible();

  const [text] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("download-as-apa.txt").click(),
  ]);
  expect(text.suggestedFilename()).toBe("refs-apa.txt");
  // The style's own order and punctuation, and the entry's own characters.
  expect((await bytesOf(text)).toString("utf8")).toBe(
    "Smith, J., & M\u00fcller, J. (2020). Measured at 10\u00a0nm with \u03b1. Nature, 580, 123\u2013130.\n",
  );

  await page.getByTestId("download-document").click();
  const [word] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("download-as-apa.docx").click(),
  ]);
  expect(word.suggestedFilename()).toBe("refs-apa.docx");
  // A Word file is a zip container.
  expect((await bytesOf(word)).subarray(0, 2).toString("latin1")).toBe("PK");
});

test("a bibliography is saved as CSL-JSON", async ({ page }) => {
  await openBibliography(page);

  const [saved] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("download-as-json").click(),
  ]);
  expect(saved.suggestedFilename()).toBe("refs.json");
  const items = JSON.parse((await bytesOf(saved)).toString("utf8")) as ReadonlyArray<{
    readonly title: string;
  }>;
  expect(items.map((item) => item.title)).toEqual(["Measured at 10\u00a0nm with \u03b1"]);
});
