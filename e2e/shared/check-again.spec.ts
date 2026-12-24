import { expect, type Page, test } from "@playwright/test";

import { openCard, toResults } from "../support/findings";
import { READING_MS } from "../support/reading";

/**
 * Checking again what a finished check left open.
 *
 * A database that did not answer the first time is asked once more, for one
 * entry or for all of them, and what is watched here is that the result never
 * leaves the screen while that happens: the score, the counts and the rows stay
 * where they are, a mark put on a finding stays on it, and a reload in the
 * middle comes back to the same place.
 */
const KEYS = [
  "smith2019",
  "jones2021",
  "lee2020",
  "kim2018",
  "park2022",
  "chen2017",
  "ivanov2015",
  "garcia2014",
  "he2016",
  "adams2013",
];
const BIBLIOGRAPHY = `${KEYS.map(
  (key) => `@article{${key},\n  title = {Work of ${key}},\n  year = {2020},\n}\n`,
).join("\n")}
@misc{,
  title = {A page with no key},
}

@misc{,
  title = {Another page with no key},
}
`;

const bibcheck = (page: Page) =>
  page.getByTestId("check-card").filter({ hasText: "BibCheck" });

/** Opens the card and every group of entries in it. */
async function openRows(page: Page): Promise<void> {
  const card = bibcheck(page);
  await openCard(card);
  await expect(card.getByTestId("finding-rows")).toBeVisible();
  while ((await card.getByTestId("show-all").count()) > 0) {
    await card.getByTestId("show-all").first().click();
  }
}

test("one entry is checked again from its row, and nothing else moves", async ({
  page,
}) => {
  await toResults(page, BIBLIOGRAPHY);
  const card = bibcheck(page);
  const counts = card.getByTestId("reference-counts");
  await expect(counts).toContainText("10 of 12 references checked");
  await expect(counts).toContainText("1 could not be checked");
  const before = await counts.textContent();
  await openRows(page);

  // A mark on a finding, which has to be there after the new result as well.
  await card
    .getByTestId("finding-rows")
    .getByRole("button", { name: /retracted/i })
    .first()
    .click();
  const fixed = card.getByRole("button", { name: "Fixed", exact: true }).first();
  await fixed.click();
  await expect(fixed).toHaveAttribute("aria-pressed", "true");

  const row = card.getByTestId("reference-row").filter({ hasText: "adams2013" });
  await row.getByRole("button").first().click();
  await expect(row.getByTestId("check-again-reason")).toHaveText(
    "Not compared: volume, pages. Crossref did not answer.",
  );
  await row.getByTestId("check-again").click();
  await expect(card.getByTestId("checking-again")).toHaveText("Checking again…");
  await expect(card.getByTestId("check-again-all")).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  // The result it had is still the result on screen.
  await expect(counts).toHaveText(before ?? "");

  // Settled: the entry joins the verified ones, and the button goes with it.
  await expect(row.getByTestId("check-again")).toHaveCount(0, { timeout: 20_000 });
  await expect(row).toHaveAttribute("data-verdict", "verified");
  await expect(counts).toContainText("1 could not be checked");
  await expect(fixed).toHaveAttribute("aria-pressed", "true");
});

test("everything left open is checked again from the card, through a reload", async ({
  page,
}) => {
  await toResults(page, BIBLIOGRAPHY);
  const card = bibcheck(page);
  const counts = card.getByTestId("reference-counts");
  const before = (await counts.textContent()) ?? "";

  await expect(card.getByTestId("check-again-all")).toHaveText(
    "Check 2 references again",
  );
  await card.getByTestId("check-again-all").click();
  await expect(card.getByTestId("checking-again")).toHaveText("Checking again…");

  // The tab goes away in the middle of it and comes back to the same result.
  await page.reload();
  await expect(page.getByTestId("results-totals")).toBeVisible({ timeout: READING_MS });
  await expect(counts).toContainText("10 of 12 references checked");
  expect(before).toContain("could not be checked");

  await expect(counts).not.toContainText("could not be checked", { timeout: 20_000 });
  await expect(card.getByTestId("checking-again")).toHaveText("");
  await expect(card.getByTestId("check-again-all")).toHaveCount(0);
});

test("the confirmation page names what the check did not cover", async ({ page }) => {
  let address: string | null = null;
  page.on("response", (response) => {
    if (!/\/jobs\//.test(new URL(response.url()).pathname)) return;
    response.text().then(
      (body) => {
        address = /"verifyUrl"\s*:\s*"([^"]+)"/.exec(body)?.[1] ?? address;
      },
      () => undefined,
    );
  });
  await toResults(page, BIBLIOGRAPHY);
  await expect(bibcheck(page).getByTestId("reference-counts")).toContainText(
    "10 of 12 references checked",
  );
  await expect.poll(() => address).not.toBeNull();

  const url = new URL(address ?? "");
  await page.goto(`${url.pathname}${url.hash}`);
  await expect(page.getByTestId("receipt-genuine")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("reference-counts")).toContainText(
    "10 of 12 references checked",
  );
  await expect(page.getByTestId("receipt-not-checked")).toHaveText(
    "2 references were not checked",
  );
});
