import { expect, test } from "@playwright/test";

import { openCard, toResults } from "../support/findings";

/**
 * "This result is wrong", from a finding on the results screen to the body that
 * leaves the browser.
 *
 * The claims are read off the wire rather than off the form: the report names
 * the finding by its module, code and identifier, it carries the request that
 * brought the result, and nothing of the manuscript or its bibliography is in
 * it - not the sentence, not the entry, not the key, not the file name. The
 * entry the finding is about is offered as a row of its own, and once that row
 * is unticked nothing of the entry goes either.
 */
test("a finding can be reported as wrong, and the report carries none of the manuscript", async ({
  page,
}) => {
  const bodies: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/client-events")) bodies.push(request.postData() ?? "");
  });

  await toResults(page);

  const card = page.getByTestId("check-card").filter({ hasText: "BibCheck" });
  await openCard(card);
  await card
    .getByTestId("finding-rows")
    .getByRole("button", { name: /retracted/i })
    .first()
    .click();

  await card.getByTestId("wrong-result").first().click();

  const form = page.getByTestId("report-dialog");
  await expect(form).toBeVisible();
  await expect(form.getByRole("heading", { name: "This result is wrong" })).toBeVisible();
  // The finding is one of the rows of what will be sent, named as the server
  // names it, and it can be unticked like the rest.
  const finding = form.getByTestId("report-part-finding");
  await expect(finding).toBeChecked();
  await expect(form).toContainText(/bibcheck · [A-Z_]+ · \S+/);
  // The entry is offered as it stands in the registry, and it can be unticked.
  const reference = form.getByTestId("report-part-reference");
  await expect(reference).toBeChecked();
  await expect(form).toContainText("doi:10.5555/smith2019attention");
  await reference.click();
  await expect(reference).not.toBeChecked();

  await form.getByTestId("report-message").fill("the notice is about a different paper");
  await form.getByTestId("report-send").click();
  await expect(form.getByTestId("report-id")).not.toBeEmpty();

  const events = bodies
    .map(
      (body) =>
        JSON.parse(body) as {
          events: { kind: string; code: string; requestId?: string }[];
        },
    )
    .flatMap((batch) => batch.events);
  const report = events.find((event) => event.kind === "user_report");
  expect(report?.code).toMatch(/^WRONG_RESULT:bibcheck\.[A-Z_]+\.\S+$/);
  expect(report?.requestId).toBeTruthy();

  const wire = bodies.join("\n");
  for (const secret of [
    "Dense retrieval",
    "frozen encoder",
    "Attention Revisited",
    "smith2019attention",
    "Smith, Jane",
    "paper.tex",
    "refs.bib",
  ]) {
    expect(wire).not.toContain(secret);
  }
});

test("the plain report form stays as it was when opened from the footer", async ({
  page,
}) => {
  await page.goto("/privacy/");
  await page.getByTestId("report-problem").click();
  const form = page.getByTestId("report-dialog");
  await expect(form.getByRole("heading", { name: "Report a problem" })).toBeVisible();
  await expect(form.getByTestId("report-part-finding")).toHaveCount(0);
});
