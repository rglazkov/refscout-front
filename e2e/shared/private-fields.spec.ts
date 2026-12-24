import { gunzipSync } from "node:zlib";

import { expect, test, type Page } from "@playwright/test";

import { openCard, toResults } from "../support/findings";
import { READING_MS } from "../support/reading";

/**
 * What a reference manager wrote about the person stays in the browser, asked
 * of the request that leaves it and of the file that is taken away afterwards.
 */
const BIBLIOGRAPHY = `@article{smith2019attention,
  title = {Attention Revisited},
  file = {/home/someone/thesis/smith.pdf},
  author = {Smith, Jane},
  owner = {someone},
  groups = {Read later},
  comment = {weak evaluation},
  annote = {ask the supervisor},
  bdsk-file-1 = {YnBsaXN0MDDSAQ},
  abstract = {We revisit attention
    on two lines.},
  year = {2019},
}

@Comment{jabref-meta: fileDirectory:/srv/private-library;}
`;

const PRIVATE = [
  "/home/someone",
  "Read later",
  "weak evaluation",
  "We revisit attention",
  "ask the supervisor",
  "YnBsaXN0MDDSAQ",
  "/srv/private-library",
];

/** The bodies of the submissions, inflated where the client compressed them. */
function submissions(page: Page): string[] {
  const bodies: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "POST" || !/\/jobs$/.test(request.url())) return;
    const body = request.postDataBuffer() ?? Buffer.alloc(0);
    const zipped = body[0] === 0x1f && body[1] === 0x8b;
    bodies.push((zipped ? gunzipSync(body) : body).toString("utf8"));
  });
  return bodies;
}

test("the private fields of a bibliography are not sent, and are in the file", async ({
  page,
}) => {
  const bodies = submissions(page);
  await toResults(page, BIBLIOGRAPHY);

  const wire = bodies.join("\n");
  expect(wire).toContain("Attention Revisited");
  for (const secret of PRIVATE) expect(wire).not.toContain(secret);

  // The corrected bibliography was written without them and opens with them.
  const card = page.getByTestId("check-card").filter({ hasText: "BibCheck" });
  await openCard(card);
  await card.getByTestId("open-artifact").click();
  const editor = page.getByTestId("editor");
  await expect(editor).toBeVisible();
  for (const secret of PRIVATE) await expect(editor).toContainText(secret);
});

test("a bibliography nobody touched is not called edited", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles({
    name: "refs.bib",
    mimeType: "text/plain",
    buffer: Buffer.from(BIBLIOGRAPHY, "utf8"),
  });
  await expect(page.getByTestId("document-card")).toContainText("characters", {
    timeout: READING_MS,
  });
  await page.getByTestId("run").click();
  await expect(page.getByTestId("results-totals")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("edited-after-run")).toHaveCount(0);
});
