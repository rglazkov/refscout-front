import { expect, test, type Page, type Request } from "@playwright/test";

import { READING_MS } from "../support/reading";

/**
 * The venue and the PreSubmit sub-checks on a document's card, walked through
 * to the request that leaves.
 *
 * Each way of giving a venue - a profile from the list, a document of the
 * buffer, pasted requirements, a file, a page fetched by its address - has to
 * arrive in the job in the shape the server reads: a profile by its id, the
 * others as a document of the job that the venue points at. The sub-checks
 * switched off have to be absent from the request, named in the plan and
 * absent from the card of the result.
 */
const MANUSCRIPT = `# Dense retrieval with frozen encoders

Dense retrieval is usually left to a frozen encoder. We submit this to a venue.
`;

const REQUIREMENTS = `Submissions are limited to eight pages. Papers must be anonymised.`;

type SentDocument = {
  readonly docId: string;
  readonly name: string;
  readonly role: string;
  readonly checks: readonly string[];
  readonly venue?: {
    readonly kind: string;
    readonly venueId?: string;
    readonly source: string;
    readonly docId?: string;
  };
  readonly options: {
    readonly presubmit: { readonly checks: readonly string[] };
    readonly cite: { readonly field?: string };
  };
};

/** One manuscript on the card, with PreSubmit ticked and its settings open. */
async function manuscriptWithPresubmit(page: Page, ...extra: string[]): Promise<void> {
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles([
    {
      name: "paper.md",
      mimeType: "text/markdown",
      buffer: Buffer.from(MANUSCRIPT, "utf8"),
    },
    ...extra.map((name) => ({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(REQUIREMENTS, "utf8"),
    })),
  ]);
  const card = page.getByTestId("document-card").filter({ hasText: "paper.md" });
  await expect(card).toContainText("characters", { timeout: READING_MS });
  const toggle = card.getByTestId("check-presubmit");
  await expect(toggle).toHaveAttribute("data-state", /checked/);
  if ((await toggle.getAttribute("data-state")) !== "checked") await toggle.click();
  await expect(toggle).toHaveAttribute("data-state", "checked");
  await card.getByTestId("configure").click();
  await expect(card.getByTestId("settings-presubmit")).toBeVisible();
  // The settings of BibCheck open above these, so the field moves down while the
  // panel opens, and a list opened on the way would go out of a phone's window
  // with it.
  let last = -1;
  await expect
    .poll(async () => {
      const before = last;
      last = (await card.boundingBox())?.height ?? 0;
      return last - before;
    })
    .toBe(0);
}

function card(page: Page) {
  return page.getByTestId("document-card").filter({ hasText: "paper.md" });
}

/** Presses "Run the check" and reads the body of the job that leaves. */
async function runAndRead(page: Page): Promise<readonly SentDocument[]> {
  const submitted = page.waitForRequest(
    (request: Request) => request.method() === "POST" && /\/jobs$/.test(request.url()),
  );
  await page.getByTestId("run").click();
  const body = (await submitted).postDataJSON() as { documents: SentDocument[] };
  return body.documents;
}

function manuscriptOf(documents: readonly SentDocument[]): SentDocument {
  const found = documents.find((document) => document.name === "paper.md");
  if (found === undefined) throw new Error("the manuscript was not in the job");
  return found;
}

/** The requirements travel as a document of the job, and the venue points at it. */
function expectRequirementsDocument(documents: readonly SentDocument[], kind: string) {
  const manuscript = manuscriptOf(documents);
  expect(manuscript.venue?.kind).toBe(kind);
  const requirements = documents.find(
    (document) => document.docId === manuscript.venue?.docId,
  );
  expect(requirements?.role).toBe("venue-requirements");
  expect(requirements?.checks).toEqual([]);
  expect(manuscript.options.presubmit.checks).toContain("venue-compliance");
}

async function openVenueList(page: Page) {
  await card(page).getByTestId("venue-trigger").click();
  await expect(page.getByTestId("venue-popover")).toBeVisible();
}

test.describe("a venue from the list", () => {
  test("a profile is chosen, its own sub-check joins the row, and a switched-off one leaves nowhere", async ({
    page,
  }) => {
    await manuscriptWithPresubmit(page);
    const settings = card(page).getByTestId("settings-presubmit");
    await expect(settings.getByTestId("presubmit-check-neurips-checklist")).toHaveCount(
      0,
    );

    await openVenueList(page);
    await page.getByTestId("venue-search").fill("neur");
    await expect(page.getByTestId("venue-profile")).toHaveCount(1);
    const row = page.getByTestId("venue-profile").first();
    await expect(row).toContainText("NeurIPS 2026");
    await expect(row).toContainText("9 pp · 2026-11-30");
    await row.click();

    await expect(card(page).getByTestId("venue-trigger")).toContainText("NeurIPS 2026");
    const checklist = settings.getByTestId("presubmit-check-neurips-checklist");
    await expect(checklist).toHaveAttribute("aria-pressed", "true");

    await settings.getByTestId("presubmit-check-double-blind").click();
    await expect(settings.getByTestId("presubmit-check-double-blind")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await expect(card(page).getByTestId("plan-venue")).toContainText(
      "NeurIPS 2026 · without double-blind",
    );

    const manuscript = manuscriptOf(await runAndRead(page));
    expect(manuscript.venue).toEqual({
      kind: "known",
      venueId: "neurips-2026",
      source: "NeurIPS 2026",
    });
    expect(manuscript.options.presubmit.checks).not.toContain("double-blind");
    expect(manuscript.options.presubmit.checks).toContain("neurips-checklist");
    expect(manuscript.options.presubmit.checks).toContain("venue-compliance");

    await expect(page.getByTestId("results-totals")).toBeVisible({ timeout: 15_000 });
    const ran = page
      .locator('[data-testid="check-card"][data-module="presubmit"]')
      .getByTestId("ran-checks");
    await expect(ran).toContainText("NeurIPS checklist");
    await expect(ran).not.toContainText("Double-blind");
  });

  test("the keyboard walks the same rows and Enter takes one", async ({ page }) => {
    await manuscriptWithPresubmit(page);
    await openVenueList(page);
    const search = page.getByTestId("venue-search");
    await expect(search).toBeFocused();
    await expect(page.getByTestId("venue-profile").first()).toBeVisible();
    await search.fill("2027");
    await search.press("ArrowDown");
    const second = page.getByTestId("venue-profile").nth(1);
    await expect(second).toHaveAttribute("aria-selected", "true");
    const name = (await second.locator("span").first().textContent()) ?? "";
    await search.press("Enter");
    await expect(card(page).getByTestId("venue-trigger")).toContainText(name);
  });

  test("a list that did not load says so, the own ways still work, and Retry brings it", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      window.sessionStorage.setItem("refscout_mock_venues", "fail"),
    );
    await manuscriptWithPresubmit(page);
    await openVenueList(page);
    await expect(page.getByTestId("venue-list-error")).toBeVisible();
    await expect(page.getByTestId("venue-way-paste")).toBeVisible();

    await page.evaluate(() => window.sessionStorage.removeItem("refscout_mock_venues"));
    await page.getByTestId("venue-list-error").getByRole("button").click();
    await expect(page.getByTestId("venue-profile").first()).toBeVisible();
  });
});

test.describe("requirements of one's own", () => {
  test("pasted requirements reach the job as a document the venue points at", async ({
    page,
  }) => {
    await manuscriptWithPresubmit(page);
    await openVenueList(page);
    await page.getByTestId("venue-way-paste").click();
    const editor = page.getByRole("dialog").locator(".cm-content");
    await editor.click();
    await page.keyboard.insertText(REQUIREMENTS);
    await page.getByRole("dialog").getByRole("button", { name: "Attach" }).click();
    await expect(card(page).getByTestId("attachment-venue")).toContainText(
      "Pasted requirements",
    );
    await expect(card(page).getByTestId("plan-venue")).toContainText(
      "Pasted requirements",
    );

    expectRequirementsDocument(await runAndRead(page), "text");
  });

  test("a file of requirements reaches the job the same way", async ({ page }) => {
    await manuscriptWithPresubmit(page);
    await card(page)
      .getByTestId("venue-file-input")
      .setInputFiles({
        name: "cfp.txt",
        mimeType: "text/plain",
        buffer: Buffer.from(REQUIREMENTS, "utf8"),
      });
    await expect(card(page).getByTestId("attachment-venue")).toContainText("cfp.txt");

    expectRequirementsDocument(await runAndRead(page), "file");
  });

  test("a document of the buffer can be named as the requirements", async ({ page }) => {
    await manuscriptWithPresubmit(page, "rules.txt");
    await expect(
      page.getByTestId("document-card").filter({ hasText: "rules.txt" }),
    ).toContainText("characters", { timeout: READING_MS });
    await openVenueList(page);
    await page.getByTestId("venue-document").filter({ hasText: "rules.txt" }).click();
    await expect(card(page).getByTestId("venue-trigger")).toContainText("rules.txt");

    const documents = await runAndRead(page);
    const manuscript = manuscriptOf(documents);
    const named = documents.find((document) => document.name === "rules.txt");
    expect(manuscript.venue?.docId).toBe(named?.docId);
  });

  for (const outcome of [
    { address: "https://venue.test/unreadable", state: "failed" },
    { address: "https://venue.test/timeout", state: "timeout" },
    { address: "https://venue.test/front-page", state: "not-requirements" },
  ] as const) {
    test(`an address that comes back ${outcome.state} says so and offers every other way`, async ({
      page,
    }) => {
      await manuscriptWithPresubmit(page);
      await openVenueList(page);
      await page.getByTestId("venue-way-link").click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Address of the page for authors").fill(outcome.address);
      await dialog.getByRole("button", { name: "Load requirements" }).click();
      await expect(dialog.getByRole("status")).toBeVisible();
      await dialog.getByRole("button", { name: "Close" }).click();

      const line = card(page).getByTestId("venue-link-state");
      await expect(line).toHaveAttribute("data-state", outcome.state);
      for (const way of [
        "Retry",
        "Choose from the list",
        "Paste requirements",
        "From a file",
      ]) {
        await expect(line.getByRole("button", { name: way })).toBeVisible();
      }
      // The way out works: the list opens from the line.
      await line.getByRole("button", { name: "Choose from the list" }).click();
      await expect(page.getByTestId("venue-popover")).toBeVisible();
    });
  }

  test("an address that has requirements on it reaches the job as their text", async ({
    page,
  }) => {
    await manuscriptWithPresubmit(page);
    await openVenueList(page);
    await page.getByTestId("venue-way-link").click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByLabel("Address of the page for authors")
      .fill("https://venue.test/call-for-papers");
    await dialog.getByRole("button", { name: "Load requirements" }).click();
    await expect(card(page).getByTestId("attachment-venue")).toBeVisible();

    expectRequirementsDocument(await runAndRead(page), "url");
  });
});

test("the subject area for Cite goes with the document and survives a reload", async ({
  page,
}) => {
  await manuscriptWithPresubmit(page);
  const cite = card(page).getByTestId("check-cite");
  if ((await cite.getAttribute("data-state")) !== "checked") await cite.click();
  const field = card(page).getByTestId("cite-field");
  await field.fill("information theory");

  await page.reload();
  await expect(card(page)).toContainText("characters", { timeout: READING_MS });
  if ((await card(page).getByTestId("cite-field").count()) === 0) {
    await card(page).getByTestId("configure").click();
  }
  await expect(card(page).getByTestId("cite-field")).toHaveValue("information theory");

  const manuscript = manuscriptOf(await runAndRead(page));
  expect(manuscript.options.cite.field).toBe("information theory");
});
