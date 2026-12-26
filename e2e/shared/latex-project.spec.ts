import { expect, test } from "@playwright/test";
import { strToU8, zipSync } from "fflate";

import { READING_MS } from "../support/reading";

/**
 * A LaTeX project brought as one archive, the way Overleaf hands it out. The
 * person drops a single file and gets the work it holds: the main file with its
 * chapters written in, its bibliography beside it, and a line that names
 * whatever the archive did not bring.
 */
function archive(name: string, files: Readonly<Record<string, string>>) {
  const bytes = zipSync(
    Object.fromEntries(
      Object.entries(files).map(([path, text]) => [path, strToU8(text)]),
    ),
  );
  return { name, mimeType: "application/zip", buffer: Buffer.from(bytes) };
}

const PROJECT = {
  "main.tex":
    "\\documentclass{article}\n\\begin{document}\n\\input{parts/intro}\\input{parts/method}\n\\include{parts/appendix}\n\\bibliography{refs}\n\\end{document}\n",
  "parts/intro.tex": "The introduction cites \\cite{smith2019}.\n",
  "parts/method.tex": "The method follows.\n",
  "refs.bib":
    "@article{smith2019, title = {A Title}, author = {Smith, A.}, year = {2019}}\n",
  "figures/plot.png": "not read",
};

test.describe("a LaTeX project in a .zip", () => {
  test("enters as its main file and its bibliography, and reaches the results", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByTestId("file-input").setInputFiles(archive("thesis.zip", PROJECT));

    // By the card's own name button: the card of the bibliography also names the
    // manuscript it is read with.
    const main = page.getByTestId("document-card").filter({
      has: page.getByRole("button", { name: "main.tex", exact: true }),
    });
    await expect(main).toContainText("characters", { timeout: READING_MS });
    await expect(main.getByTestId("project-joined")).toHaveText(
      "Put together from 3 files of thesis.zip; main file main.tex.",
    );
    await expect(main.getByTestId("project-missing")).toContainText("parts/appendix");
    await expect(page.getByText("refs.bib").first()).toBeVisible();
    await expect(page.getByText("thesis.zip is a")).toHaveCount(0);

    await page.getByTestId("run").click();
    await expect(page.getByTestId("results-totals")).toBeVisible({ timeout: 30_000 });
  });

  test("says what is wrong with an archive that holds no work", async ({ page }) => {
    await page.goto("/");
    await page
      .getByTestId("file-input")
      .setInputFiles(archive("figures.zip", { "notes.tex": "Only notes.\n" }));

    await expect(page.getByText(/figures\.zip holds no \.tex file/)).toBeVisible({
      timeout: READING_MS,
    });
    await expect(page.getByTestId("document-card")).toHaveCount(0);
  });

  test("several projects of a dissertation's size are each put together whole", async ({
    page,
  }) => {
    test.slow();
    const chapters = 30;
    const files: Record<string, string> = {
      "main.tex": `\\documentclass{book}\n\\begin{document}\n${Array.from(
        { length: chapters },
        (_, index) => `\\include{chapters/c${index}}`,
      ).join("\n")}\n\\end{document}\n`,
    };
    for (let chapter = 0; chapter < chapters; chapter += 1) {
      files[`chapters/c${chapter}.tex`] = Array.from(
        { length: 500 },
        (_, line) =>
          `Sentence ${chapter * 500 + line} reports ${(line * 7919) % 104729} cases of the study.`,
      ).join("\n");
    }
    await page.goto("/");
    await page
      .getByTestId("file-input")
      .setInputFiles(
        ["one.zip", "two.zip", "three.zip"].map((name) => archive(name, files)),
      );

    const joined = page.getByTestId("project-joined");
    await expect(joined).toHaveCount(3, { timeout: READING_MS * 3 });
    for (const [index, name] of ["one.zip", "two.zip", "three.zip"].entries()) {
      await expect(joined.nth(index)).toContainText(`31 files of ${name}`);
    }
    await expect(page.getByTestId("project-missing")).toHaveCount(0);
  });
});
