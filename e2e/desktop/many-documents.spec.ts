import { expect, test, type Page } from "@playwright/test";

/**
 * The redesigned flow at the size it is used at: ten documents let go over the
 * window at once, two of them as long as a dissertation, then one more dropped
 * over the filled buffer, then a check over all of them.
 *
 * Each step has a test of its own with one small document, and with one small
 * document every one of them is fast whatever it does. What only shows at this
 * size is the cost: a layer that grows over a page holding megabytes of text, a
 * zone that has to fly while ten documents are being read behind it, and a
 * results screen that has to draw every document's cards. Anything that
 * stalls, drops a document or draws one twice is found here.
 *
 * Drag and drop is a pointer's business, so this lives with the wide screen;
 * the second engine runs it too, because what a drag delivers and how fast a
 * long document is read are that engine's own answers.
 */

/** A paragraph of a thesis: about a thousand characters, citing one work. */
function paragraph(index: number): string {
  return (
    `Paragraph ${index + 1}. Dense retrieval is usually left to a frozen encoder, ` +
    `and the question this chapter asks is what is lost when it is. ` +
    "The measurements below repeat the setting of the earlier study on a larger corpus, " +
    "with the same queries, the same relevance judgements and the same cut-off, " +
    "so that any difference in the result is a difference in the encoder alone. ".repeat(
      8,
    ) +
    `As argued before \\cite{smith2019attention}, the effect is small but consistent.`
  );
}

/** A LaTeX thesis of about a million characters. */
const THESIS = [
  "\\documentclass{book}",
  "\\begin{document}",
  ...Array.from({ length: 1_100 }, (_, index) => paragraph(index)),
  "\\bibliography{refs}",
  "\\end{document}",
  "",
].join("\n\n");

/** A Markdown book of about two million characters. */
const BOOK = [
  "# A book on retrieval",
  ...Array.from({ length: 2_000 }, (_, index) =>
    index % 50 === 0
      ? `## Chapter ${index / 50 + 1}\n\n${paragraph(index)}`
      : paragraph(index),
  ),
  "",
].join("\n\n");

const SMALL: readonly { name: string; text: string }[] = [
  {
    name: "refs.bib",
    text: "@article{smith2019attention,\n  title = {Attention Revisited},\n  author = {Smith, Jane},\n  year = {2019},\n}\n",
  },
  {
    name: "abstract.txt",
    text: "Dense retrieval is usually left to a frozen encoder.\n",
  },
  { name: "notes.md", text: "# Notes\n\nA claim that still needs a source.\n" },
  {
    name: "chapter-1.tex",
    text: "\\documentclass{article}\n\\begin{document}\nThe first chapter.\n\\end{document}\n",
  },
  {
    name: "chapter-2.tex",
    text: "\\documentclass{article}\n\\begin{document}\nThe second chapter.\n\\end{document}\n",
  },
  { name: "glossary.gls", text: "\\newacronym{ir}{IR}{information retrieval}\n" },
  { name: "reply.md", text: "# Reply to the reviewers\n\nWe thank the reviewers.\n" },
  {
    name: "cover-letter.txt",
    text: "Dear editor, please find the manuscript attached.\n",
  },
];

const TEN = [
  { name: "thesis.tex", text: THESIS },
  { name: "book.md", text: BOOK },
  ...SMALL,
];

/** Long enough for two dissertations to be read on the slower path of the second engine. */
const READING_MANY_MS = 80_000;

test.setTimeout(240_000);

/** Starts a drag over the page carrying these files. */
async function dragIn(
  page: Page,
  files: readonly { name: string; text: string }[],
): Promise<void> {
  await page.evaluate((files) => {
    const data = new DataTransfer();
    for (const file of files) {
      data.items.add(new File([file.text], file.name, { type: "text/plain" }));
    }
    (window as unknown as { drag: DataTransfer }).drag = data;
    document.body.dispatchEvent(
      new DragEvent("dragenter", { bubbles: true, cancelable: true, dataTransfer: data }),
    );
  }, files);
}

/** Lets the drag go at a point of the window, once the layer has finished growing. */
async function dropAt(page: Page, x: number, y: number): Promise<void> {
  const layer = page.getByTestId("drop-overlay");
  await expect(layer).toBeVisible();
  await expect
    .poll(() => layer.evaluate((element) => element.getAnimations().length))
    .toBe(0);
  await page.evaluate(
    ({ x, y }) => {
      const data = (window as unknown as { drag: DataTransfer }).drag;
      const target = document.elementFromPoint(x, y);
      if (target === null) throw new Error("nothing at the point of the drop");
      const init = {
        bubbles: true,
        cancelable: true,
        dataTransfer: data,
        clientX: x,
        clientY: y,
      };
      target.dispatchEvent(new DragEvent("dragover", init));
      target.dispatchEvent(new DragEvent("drop", init));
    },
    { x, y },
  );
  await expect(layer).toHaveCount(0);
}

test("ten documents, two of them dissertations, go from the first screen to results", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("#first-screen-zone [data-testid=drop-zone]")).toBeVisible();

  // All ten at once, let go in a corner of the page far from the zone.
  await dragIn(page, TEN);
  await dropAt(page, 4, 4);

  // The zone has gone to the strip and come to rest there, with a card for
  // every document - each one once.
  const zone = page.getByTestId("zone-strip").getByTestId("drop-zone");
  await expect(zone).toHaveAttribute("data-compact", "");
  await expect
    .poll(() => zone.evaluate((element) => (element as HTMLElement).style.position))
    .toBe("");
  const cards = page.getByTestId("document-card");
  await expect(cards).toHaveCount(TEN.length);
  for (const { name } of TEN) {
    // By the card's own name button: a manuscript's card also names the .bib
    // it was linked with.
    await expect(
      cards.filter({ has: page.getByRole("button", { name, exact: true }) }),
    ).toHaveCount(1);
  }

  // Every one of them is read, the dissertations included.
  for (const card of await cards.all()) {
    await expect(card).toContainText("characters", { timeout: READING_MANY_MS });
  }
  // Both are read whole: a count in the millions, not a document cut short.
  for (const name of ["thesis.tex", "book.md"]) {
    await expect(
      cards.filter({ has: page.getByRole("button", { name, exact: true }) }),
    ).toContainText(/\d,\d{3},\d{3} characters/);
  }

  // One more, dropped over the filled buffer: the strip takes it the same way.
  await dragIn(page, [{ name: "appendix.md", text: "# Appendix\n\nTables.\n" }]);
  const width = page.viewportSize()?.width ?? 0;
  await dropAt(page, width - 4, 4);
  await expect(cards).toHaveCount(TEN.length + 1);
  await expect(cards.filter({ hasText: "appendix.md" })).toContainText("characters", {
    timeout: READING_MANY_MS,
  });

  // The reference check is ticked on every text that is brought in, plain
  // prose included, so all eleven go.
  const sent = [...TEN.map(({ name }) => name), "appendix.md"];
  await expect(page.getByTestId("sending-counts")).toContainText(
    `Will be sent: ${sent.length} documents`,
  );

  // A check over all of it: results come back for every document sent, and
  // for each of them once.
  await page.getByTestId("run").click();
  await expect(page.getByTestId("results-totals")).toBeVisible({ timeout: 120_000 });
  const results = page.getByTestId("document-results");
  // The .bib is read by the reference check of the manuscript that names it,
  // so its references are reported there, once, and it has no section of its
  // own.
  const reported = sent.filter((name) => name !== "refs.bib");
  await expect(results).toHaveCount(reported.length, { timeout: 60_000 });
  for (const name of reported) {
    await expect(
      results.filter({ has: page.getByRole("heading", { name, exact: true }) }),
    ).toHaveCount(1);
  }
});
