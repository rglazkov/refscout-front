import { expect, test, type Page } from "@playwright/test";

import { READING_MS } from "../support/reading";

/**
 * The findings of a check card at the size of a dissertation: rows standing on
 * the ground of their severity, findings of one kind folded into a group, and
 * the filters over them. Every one of these is a view - the counters keep the
 * whole result whatever is chosen, and once its groups are opened the list has
 * one row for every finding that was returned.
 *
 * The size comes from the manuscript: it cites fifteen hundred works that its
 * bibliography does not carry, and BibCheck reports each of those citations.
 */
const MISSING = 1500;

const MANUSCRIPT = [
  "\\documentclass{article}",
  "\\begin{document}",
  "As shown by \\cite{smith2019attention}, retrieval is usually left to a frozen encoder.",
  ...Array.from(
    { length: MISSING },
    (_, index) =>
      `Claim number ${index + 1} rests on earlier work \\cite{gap${index + 1}}.`,
  ),
  "\\bibliography{refs}",
  "\\end{document}",
  "",
].join("\n");

const BIBLIOGRAPHY = `@article{smith2019attention,
  title = {Attention Revisited},
  author = {Smith, Jane},
  year = {2019},
}
`;

/** Every finding BibCheck returns for it: the citations, a retracted entry and an uncited one. */
const TOTAL = MISSING + 2;
const CRITICAL = MISSING + 1;

async function toOpenedCard(page: Page) {
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles({
    name: "thesis.tex",
    mimeType: "text/plain",
    buffer: Buffer.from(MANUSCRIPT, "utf8"),
  });
  await expect(page.getByTestId("document-card")).toContainText("characters", {
    timeout: READING_MS,
  });
  await page.getByTestId("configure").click();
  await page.getByTestId("attach-input-bibcheck").setInputFiles({
    name: "refs.bib",
    mimeType: "text/plain",
    buffer: Buffer.from(BIBLIOGRAPHY, "utf8"),
  });
  await expect(page.getByTestId("attachment-bibcheck")).toContainText("refs.bib");
  await page.getByTestId("run").click();
  await expect(page.getByTestId("results-totals")).toBeVisible({ timeout: 30_000 });

  const card = page.getByTestId("check-card").filter({ hasText: "BibCheck" });
  await card.getByRole("button", { name: `Open (${TOTAL})` }).click();
  await expect(card.getByTestId("finding-rows")).toBeVisible();
  return card;
}

/** What the counters say: on the card, and across the documents. */
async function counters(page: Page, card: ReturnType<Page["getByTestId"]>) {
  return {
    card: await card.locator("p").filter({ hasText: "critical" }).first().innerText(),
    totals: await page.getByTestId("results-totals").innerText(),
  };
}

test("findings stand on the ground of their severity, and one kind folds into one row", async ({
  page,
}) => {
  const card = await toOpenedCard(page);
  const rows = card.getByTestId("finding-rows").locator(":scope > li");

  // Three lines stand for all of it: the retracted entry, the uncited entry,
  // and the fifteen hundred citations as one group.
  await expect(rows).toHaveCount(3);
  const group = card.getByTestId("finding-group");
  await expect(group).toContainText("1,500 citations have no entry in the bibliography");
  await expect(group.getByTestId("finding-key")).toHaveCount(3);
  await expect(group.getByTestId("show-all")).toHaveText("Show all 1,500");

  // The ground says the severity without the dot: a critical row and a warning
  // row stand on different colours, and neither on the card's own.
  const grounds = await rows.evaluateAll((items) =>
    items.map((item) => ({
      severity: item.getAttribute("data-severity"),
      ground: getComputedStyle(item).backgroundColor,
    })),
  );
  const cardGround = await card.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  const critical = grounds.find((row) => row.severity === "critical")?.ground;
  const warning = grounds.find((row) => row.severity === "warning")?.ground;
  expect(critical).toBeDefined();
  expect(warning).toBeDefined();
  expect(critical).not.toBe(warning);
  expect(critical).not.toBe(cardGround);
  expect(warning).not.toBe(cardGround);
});

test("filters change the view and never the counters", async ({ page }) => {
  const card = await toOpenedCard(page);
  const rows = card.getByTestId("finding-rows").locator(":scope > li");
  const before = await counters(page, card);

  await expect(card.getByTestId("level-all")).toContainText(String(TOTAL));
  await expect(card.getByTestId("level-critical")).toContainText(String(CRITICAL));
  await expect(card.getByTestId("level-warning")).toContainText("1");

  await card.getByTestId("level-critical").click();
  await expect(card.getByTestId("level-critical")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(rows).toHaveCount(2);
  await expect(card.getByTestId("finding-group")).toContainText("1,500");
  expect(await counters(page, card)).toEqual(before);

  // A kind chosen with a level it does not have leaves nothing, and the list
  // says so where it was.
  await card.getByTestId("type-chip").filter({ hasText: "Uncited" }).click();
  await expect(card.getByTestId("findings-empty")).toHaveText(
    "No findings of this kind.",
  );
  expect(await counters(page, card)).toEqual(before);

  await card.getByTestId("level-all").click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute("data-severity", "warning");

  // The chips count the whole result as well, chosen or not.
  await expect(
    card.getByTestId("type-chip").filter({ hasText: "No entry" }),
  ).toContainText(String(MISSING));
  expect(await counters(page, card)).toEqual(before);
});

test("Show all opens the group into a row for every finding, and nothing is lost", async ({
  page,
}) => {
  const card = await toOpenedCard(page);
  // The only open list on the page, found by its own name. Looking for it inside
  // the card that says "BibCheck" would read the text of every row on each poll,
  // on the very thread that is drawing them.
  const rows = page.getByTestId("finding-rows").locator(":scope > li");

  // Where the group stands: the most serious findings come first, so its place
  // is read off the list rather than assumed.
  const at = await rows.evaluateAll((items) =>
    items.findIndex((item) => item.querySelector("[data-testid=show-all]") !== null),
  );
  expect(at).toBeGreaterThanOrEqual(0);
  await card.getByTestId("show-all").click();
  // The rows the group became are where it was, and the first of them has the
  // focus the pressed button had.
  await expect(card.getByTestId("finding-group")).toHaveCount(0);
  const first = rows.nth(at);
  await expect(first).toContainText("A citation has no entry in the bibliography");
  await expect(first.getByRole("button").first()).toBeFocused();

  // A row carries its panel from the first time it is opened, and opens at once
  // however many rows are still being drawn after it.
  await expect(page.getByTestId("issue-quote")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(first.getByRole("button", { name: "Fixed" })).toBeVisible();
  // It is the first citation of the manuscript, once its place has been worked
  // out on the text - which, for this many findings, takes the resolver a while.
  await expect(first.getByTestId("issue-quote")).toContainText(/\\cite\{gap1\}(?!\d)/, {
    timeout: 30_000,
  });
  await expect(page.getByTestId("issue-quote")).toHaveCount(1);

  // Every finding the check returned is a row of its own once the list has
  // finished drawing.
  await expect(rows).toHaveCount(TOTAL, { timeout: 30_000 });
  const severities = await rows.evaluateAll((items) =>
    items.map((item) => item.getAttribute("data-severity")),
  );
  expect(severities.filter((severity) => severity === "critical")).toHaveLength(CRITICAL);
  expect(severities.filter((severity) => severity === "warning")).toHaveLength(1);
});
