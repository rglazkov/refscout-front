import { expect, test, type Page } from "@playwright/test";

import { toResults } from "../support/findings";
import { READING_MS } from "../support/reading";

/**
 * The three screens a visitor spends their time on - the empty first screen,
 * a buffer of documents, and the results of a check - as pictures, in both
 * themes, at the width of a laptop and at the width of a phone.
 *
 * Every other test here asks one question of a screen: is this contrast high
 * enough, does this control keep its size, did that document arrive. None of
 * them would notice a card that lost its ground, a heading that fell back to
 * the interface face or a block that slid under another, and those are the
 * ways a redesign comes apart. A picture notices all of them at once.
 *
 * The pictures were compared with the design by eye when they were first taken,
 * and from then on they hold the screens where they are: a change that moves a
 * pixel on purpose updates them in the same change, with
 * `npx playwright test e2e/snapshots --update-snapshots`.
 *
 * Text is rendered by the operating system, so each platform keeps its own
 * pictures: the ones for Linux are what the nightly lane compares against, and
 * they are taken in the same container image that lane runs in.
 */

const MANUSCRIPT = `\\documentclass{article}
\\begin{document}
\\section{Introduction}
Dense retrieval is usually left to a frozen encoder \\cite{smith2019attention}.
\\bibliography{refs}
\\end{document}
`;

const BIBLIOGRAPHY = `@article{smith2019attention,
  title = {Attention Revisited},
  author = {Smith, Jane},
  year = {2019},
}
`;

const NOTES = `# Notes on retrieval

A short draft with one claim and no references yet.
`;

/**
 * The page is at its top, drawn in its final faces, the header knows who is
 * here, and nothing is still on its way in. The header reads what is scrolling under it, so a page left scrolled
 * by a focus that moved down it would be pictured with a different header.
 */
async function settled(page: Page): Promise<void> {
  // The header's way into the account is the static link until the session is
  // known, and then says what the server answered; the mock server answers with
  // a session, so the picture is of the header that knows it.
  await expect(page.locator("header").getByTestId("account-link")).toHaveText("Account", {
    timeout: READING_MS,
  });
  await page.evaluate(async () => {
    window.scrollTo({ top: 0, behavior: "instant" });
    await document.fonts.ready;
    await new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(() => done(null))),
    );
  });
}

async function toBuffer(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles([
    {
      name: "paper.tex",
      mimeType: "text/plain",
      buffer: Buffer.from(MANUSCRIPT, "utf8"),
    },
    { name: "refs.bib", mimeType: "text/plain", buffer: Buffer.from(BIBLIOGRAPHY) },
    { name: "notes.md", mimeType: "text/markdown", buffer: Buffer.from(NOTES) },
  ]);
  const cards = page.getByTestId("document-card");
  await expect(cards).toHaveCount(3);
  for (const card of await cards.all()) {
    await expect(card).toContainText("characters", { timeout: READING_MS });
  }
  // The focus lands on the first document when it arrives. The ring around it
  // is part of the screen and is in the picture; the pointer is not.
  await page.mouse.move(0, 0);
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test("the empty first screen", async ({ page }) => {
      await page.goto("/");
      await expect(page.getByTestId("drop-zone")).toBeVisible();
      await settled(page);
      // The posts on the home page are whichever were published last, so they
      // are left out of the picture: publishing one is not a change of screen.
      // That they are there, and in order, is asked by the blog's own tests.
      await page
        .getByRole("region", { name: "From the blog" })
        .getByRole("list")
        .evaluate((list) => {
          list.style.display = "none";
        });
      await expect(page).toHaveScreenshot(`home-${colorScheme}.png`, { fullPage: true });
    });

    test("a buffer of documents", async ({ page }) => {
      await toBuffer(page);
      await settled(page);
      await expect(page).toHaveScreenshot(`buffer-${colorScheme}.png`, {
        fullPage: true,
      });
    });

    test("the results of a check", async ({ page }) => {
      await toResults(page);
      const card = page.getByTestId("check-card").filter({ hasText: "BibCheck" });
      await card.getByRole("button", { name: /Open \(/ }).click();
      const rows = card.getByTestId("finding-rows");
      await expect(rows).toBeVisible();
      // A row names its place once a worker has looked for it in the text, which
      // happens after the results are on the screen, and on a phone that name is
      // one more line in the row. The picture is of the rows that have it.
      await expect(rows.getByText("3 places")).toBeVisible({ timeout: READING_MS });
      await expect(rows.getByText("place not found")).toBeVisible({
        timeout: READING_MS,
      });
      await page.mouse.move(0, 0);
      await settled(page);
      await expect(page).toHaveScreenshot(`results-${colorScheme}.png`, {
        fullPage: true,
        // How long ago the check ran is the one thing on the screen that the
        // clock changes; the mock's results carry a fixed date in the past.
        mask: [page.locator("#results-heading + p")],
      });
    });
  });
}
