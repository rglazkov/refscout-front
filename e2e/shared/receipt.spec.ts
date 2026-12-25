import { expect, type Page, test } from "@playwright/test";

import { openCard, toResults } from "../support/findings";

/**
 * Five entries, so that every way an entry can come out is on the card: the
 * retracted one is read in the row of its finding, the one with no record and
 * the one no database answered for stand in rows of their own, and the two that
 * were found fold into one group.
 */
const BIBLIOGRAPHY = ["smith2019attention", "jones2021", "lee2020", "kim2018", "park2022"]
  .map((key) => `@article{${key},\n  title = {Work of ${key}},\n  year = {2020},\n}\n`)
  .join("\n");

/**
 * The signed address the server put on the check, read off the result as it
 * arrives - the address the receipt's QR code carries.
 */
function watchVerifyUrl(page: Page): () => string | null {
  let found: string | null = null;
  page.on("response", (response) => {
    if (!/\/jobs\//.test(new URL(response.url()).pathname)) return;
    response.text().then(
      (body) => {
        const match = /"verifyUrl"\s*:\s*"([^"]+)"/.exec(body);
        if (match?.[1] !== undefined) found = match[1];
      },
      () => undefined,
    );
  });
  return () => found;
}

/**
 * The result of every checked entry, and the receipt that names them.
 *
 * Three claims are read off a real browser here. The BibCheck card says how
 * every entry came out and lists each one with the sources asked. The receipt
 * downloads as a PDF named by the check's code, and nothing about it is sent
 * anywhere. And the address its QR code carries opens a page that confirms
 * the receipt with the server - and says so plainly when the address was
 * altered.
 */
test("every checked entry has a result on the card, and the receipt can be downloaded and confirmed", async ({
  page,
}) => {
  const verifyUrl = watchVerifyUrl(page);
  const sent: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      /\/report\//.test(new URL(request.url()).pathname)
    ) {
      sent.push(request.url());
    }
  });

  await toResults(page, BIBLIOGRAPHY);
  const card = page.getByTestId("check-card").filter({ hasText: "BibCheck" });

  await expect(card.getByTestId("reference-counts")).toHaveText(
    "5 references checked: 1 retracted, 1 with no match found, 1 not checked, 2 match the record",
  );

  await openCard(card);
  // The verified entries fold into one group; every other entry is read once,
  // in its own row or in the row of the finding about it.
  await expect(card.getByTestId("reference-group")).toContainText(
    "2 references match the record",
  );
  const row = card.getByTestId("reference-row").filter({ hasText: "lee2020" });
  await expect(row).toHaveAttribute("data-verdict", "unchecked");
  await row.getByRole("button").first().click();
  await expect(row.getByTestId("reference-source")).toHaveCount(2);
  await expect(row.getByTestId("reference-source").first()).toContainText(
    "did not answer",
  );

  await card
    .getByTestId("finding-rows")
    .getByRole("button", { name: /retracted/i })
    .first()
    .click();
  await expect(card.getByTestId("reference-sources").first()).toBeVisible();

  // The DOIs of the verified entries, ready to paste into a bibliography.
  await expect(card.getByTestId("copy-dois")).toHaveText("Copy all 2 DOIs");

  const downloading = page.waitForEvent("download");
  await card.getByTestId("download-receipt").click();
  const file = await downloading;
  expect(file.suggestedFilename()).toMatch(
    /^verification-receipt-RS-[0-9A-Z]{4}-[0-9A-Z]{4}\.pdf$/,
  );
  // The receipt is written in the browser; the server keeps no copy of it.
  expect(sent).toHaveLength(0);

  await expect.poll(verifyUrl).not.toBeNull();
  const address = new URL(verifyUrl() ?? "");
  expect(address.hash).toMatch(/^#s=/);

  await page.goto(`${address.pathname}${address.hash}`);
  await expect(page.getByTestId("receipt-genuine")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("receipt-code")).toHaveText(
    /^RS-[0-9A-Z]{4}-[0-9A-Z]{4}$/,
  );
  await expect(page.getByTestId("reference-counts")).toContainText(
    "5 references checked",
  );

  // One character of the signed payload changed, and the page no longer vouches
  // for it.
  const token = address.hash.slice(3);
  const altered = `${token[0] === "A" ? "B" : "A"}${token.slice(1)}`;
  await page.goto(`${address.pathname}#s=${altered}`);
  await page.reload();
  await expect(page.getByTestId("receipt-screen")).toHaveAttribute(
    "data-state",
    "changed",
    { timeout: 20_000 },
  );
  await expect(page.getByTestId("receipt-refused")).toBeVisible();
});

test("the receipt page says plainly when there is nothing to show", async ({ page }) => {
  await page.goto("/check-report/#s=not-a-token");
  await expect(page.getByTestId("receipt-screen")).toHaveAttribute(
    "data-state",
    "no_signature",
    { timeout: 20_000 },
  );

  await page.goto("/check-report/");
  await page.reload();
  await expect(page.getByTestId("receipt-screen")).toHaveAttribute(
    "data-state",
    "no-token",
    { timeout: 20_000 },
  );
});
