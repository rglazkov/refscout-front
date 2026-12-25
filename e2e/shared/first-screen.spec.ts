import { expect, test } from "@playwright/test";

import { PASTE_BUTTON } from "../support/intake";
import { READING_MS } from "../support/reading";

/**
 * The empty first screen: the words, the drop zone, the two modes and the
 * tiles under them, at both widths.
 */
test("the first screen reads head, lead, zone, modes - in the page and by keyboard", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("drop-zone")).toBeVisible();

  // The order of the markup is the order of a phone; the wide grid only moves
  // the zone to the right, so a screen reader and the keyboard go through the
  // screen in the order the eye does.
  const order = await page.evaluate(() => {
    const parts = [
      document.querySelector("h1"),
      document.querySelector(".first-lead"),
      document.querySelector("[data-testid=drop-zone]"),
      document.querySelector("[data-testid=enter-scout]"),
    ];
    return parts.every(
      (part, index) =>
        index === 0 ||
        (parts[index - 1]?.compareDocumentPosition(part as Node) ?? 0) &
          Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });
  expect(order).toBe(true);

  await page.getByRole("button", { name: "Choose files" }).focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "No file? Paste your text" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("try-sample")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("enter-scout")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("enter-diff")).toBeFocused();
});

test("the zone says what the product promises while the buffer is empty", async ({
  page,
}) => {
  await page.goto("/");
  const zone = page.getByTestId("drop-zone");
  await expect(zone).toContainText("Drop your documents here");
  await expect(zone).toContainText("No sign-up needed");
  await expect(zone).toContainText(
    "Every reference is looked up in live scholarly databases.",
  );
  await expect(zone).toContainText(
    "We delete your text within one hour after the check.",
  );
  await expect(zone.getByRole("button", { name: PASTE_BUTTON })).toHaveText(
    "No file? Paste your text",
  );
});

test("the sample comes into the buffer by the path a file takes", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("try-sample").click();

  const card = page.getByTestId("document-card");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("sample-manuscript.tex");
  await expect(card).toContainText("characters", { timeout: READING_MS });

  // With a document in, the zone is the strip above the list: the sample and
  // the promises have done their work and leave, and the second way in is
  // called by what it does. The heading asks for more of the same.
  const zone = page.getByTestId("drop-zone");
  await expect(zone).toHaveAttribute("data-compact", "");
  await expect(zone.getByRole("heading")).toHaveText("Drop more files");
  await expect(page.getByTestId("try-sample")).toHaveCount(0);
  await expect(zone.getByRole("button", { name: PASTE_BUTTON })).toHaveText("Paste text");
  await expect(page.locator("#mode-entries")).toHaveAttribute("inert", "");
});

test("seven tiles, each leading to the page of its check", async ({ page }) => {
  await page.goto("/");
  const tiles = page.getByTestId("task-tile");
  await expect(tiles).toHaveCount(7);

  const targets = await tiles.evaluateAll((links) =>
    links.map((link) => new URL((link as HTMLAnchorElement).href).pathname),
  );
  for (const target of targets) expect(target).toMatch(/\/features\/[a-z]+\/$/);
  expect(new Set(targets)).toEqual(
    new Set([
      "/features/bibcheck/",
      "/features/scout/",
      "/features/presubmit/",
      "/features/glossary/",
      "/features/diffchecker/",
      "/features/cite/",
    ]),
  );

  // A tile is named by its heading, not by every word inside it.
  await expect(page.getByRole("link", { name: "Compare drafts" })).toBeVisible();
});

test("under the first screen: what comes back, where it is looked up, how it differs, and the price", async ({
  page,
}) => {
  await page.goto("/");

  // The blocks stand in the order a first visit reads them.
  const order = await page.evaluate(() =>
    [
      "example-title",
      "why-title",
      "task-tiles-title",
      "checked-against-title",
      "differences-title",
      "blog-strip-title",
      "publisher-check-title",
      "pricing-teaser-title",
    ]
      .map((id) => document.getElementById(id))
      .filter((heading) => heading !== null)
      .every(
        (heading, index, all) =>
          index === 0 ||
          (all[index - 1]?.compareDocumentPosition(heading) ?? 0) &
            Node.DOCUMENT_POSITION_FOLLOWING,
      ),
  );
  expect(order).toBe(true);

  // The example is a picture of a result with one thing in it that acts: the
  // registry record, in a new tab.
  const example = page.getByTestId("example-result");
  await expect(example).toContainText(
    "42 references checked: 1 retracted, 2 with no match found, 39 match the record",
  );
  await expect(example.getByRole("button")).toHaveCount(0);
  const record = example.getByTestId("example-record");
  await expect(record).toHaveAttribute(
    "href",
    "https://doi.org/10.1016/S0140-6736(97)11096-0",
  );
  await expect(record).toHaveAttribute("target", "_blank");
  await expect(record).toHaveAttribute("rel", /noopener/);

  // A figure about invented references is itself a claim to check, so each one
  // stands with a link to where it comes from.
  const why = page.getByRole("region", { name: "Why this matters" });
  for (const [figure, host] of [
    ["1 in 5", /^https:\/\/pmc\.ncbi\.nlm\.nih\.gov\//],
    ["1 in 277", /^https:\/\/retractionwatch\.com\//],
  ] as const) {
    const card = why.getByRole("listitem").filter({ hasText: figure });
    await expect(card.getByRole("link")).toHaveAttribute("href", host);
    await expect(card.getByRole("link")).toHaveAttribute("rel", /noopener/);
  }

  // Two registries by their own logos, and both files arrive.
  for (const name of ["Metadata from Crossref", "arXiv"]) {
    const logo = page.getByRole("img", { name });
    await expect(logo).toBeVisible();
    await expect
      .poll(() => logo.evaluate((image) => (image as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);
  }
  await expect(page.getByText("Sources do not endorse")).toBeVisible();

  await expect(page.getByText("No AI model in the reference check")).toBeVisible();
  await page.getByRole("link", { name: "See pricing" }).click();
  await expect(page).toHaveURL(/\/pricing\/$/);
});

test("the home page leads to the assistant setup, and each assistant has its steps", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Set up MCP" }).click();
  await expect(page).toHaveURL(/\/mcp\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "RefScout in your AI assistant",
  );
  await expect(page.getByTestId("server-address")).toHaveText(
    "https://mcp.refscout.app/mcp",
  );

  // Every setup is in the page and exactly the chosen one is shown.
  const names = {
    claude: "Claude",
    chatgpt: "ChatGPT",
    cursor: "Cursor",
    vscode: "VS Code",
  } as const;
  const group = page.getByRole("group", { name: "Assistant" });
  for (const [id, name] of Object.entries(names)) {
    await group.getByRole("button", { name, exact: true }).click();
    for (const other of Object.keys(names)) {
      const panel = page.getByTestId(`assistant-${other}`);
      if (other === id) await expect(panel).toBeVisible();
      else await expect(panel).toBeHidden();
    }
  }

  // The editor's own address reaches the page as written.
  await expect(page.getByRole("link", { name: "Install in Cursor" })).toHaveCount(0);
  await group.getByRole("button", { name: "Cursor", exact: true }).click();
  await expect(page.getByRole("link", { name: "Install in Cursor" })).toHaveAttribute(
    "href",
    /^cursor:\/\/anysphere/,
  );
});

test("the footer leads to the terms, whose MCP part opens below the header", async ({
  page,
}) => {
  await page.goto("/mcp/");
  await page
    .getByRole("contentinfo")
    .getByRole("link", { name: "Terms", exact: true })
    .click();
  await expect(page).toHaveURL(/\/terms\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Terms of Service");

  await page.goto("/privacy/#mcp");
  const heading = page.getByRole("heading", { name: /^15\. Public MCP server/ });
  await expect(heading).toBeInViewport();
  const header = await page.locator("header").first().boundingBox();
  await expect
    .poll(async () => (await heading.boundingBox())?.y ?? 0)
    .toBeGreaterThan((header?.y ?? 0) + (header?.height ?? 0));
});

test("the footer leads to the AI-use disclosure, and the page says where a model works", async ({
  page,
}) => {
  await page.goto("/privacy/");
  await page
    .getByRole("contentinfo")
    .getByRole("link", { name: "AI-use disclosure" })
    .click();
  await expect(page).toHaveURL(/\/ai-use\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("AI-use disclosure");
  await expect(page.getByRole("heading", { name: "Where a model works" })).toBeVisible();
});
