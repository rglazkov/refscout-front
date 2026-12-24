import { expect, test } from "@playwright/test";

import { buildDocx, buildPdf, paragraph, textPage } from "../../src/test/corpus";

/**
 * Every kind of document is read - and one of them written back out - in
 * whatever engine is running this.
 *
 * This is the test the second browser project exists for, and it is written as
 * one page rather than as a file of scenarios on purpose: what it asks is not
 * about the product's behaviour - `manuscripts.spec.ts` covers that - but about
 * whether a worker starts at all here.
 *
 * It is worth its own file because the defect it guards against does not look
 * like a defect. A worker that will not start answers nothing, raises nothing
 * and logs nothing, so the person sees a document that reads for two minutes
 * and then a message about their file. The whole suite was green while that was
 * true of every document in Firefox, because the whole suite ran in Chromium.
 */
/*
 * One at a time. Every test here reads real documents through a worker on a
 * budget generous enough to survive a browser that has to fall back to the
 * second build of it, and three of them racing for the same processor turns a
 * question about whether a worker starts into a question about how busy the
 * machine was.
 */
test.describe.configure({ mode: "default" });

const MANUSCRIPT = `\\documentclass{article}
\\begin{document}
A manuscript brought as LaTeX.
\\end{document}
`;

test("a worker starts here, reads every format and writes one back", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("drop-zone")).toBeVisible();

  await page.getByTestId("file-input").setInputFiles([
    {
      name: "paper.tex",
      mimeType: "text/plain",
      buffer: Buffer.from(MANUSCRIPT, "utf8"),
    },
    {
      name: "paper.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(buildPdf([textPage(["A page of prose in a PDF."])])),
    },
    {
      name: "thesis.docx",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      buffer: Buffer.from(buildDocx(paragraph("A paragraph of a Word document."))),
    },
  ]);

  // Generous, and it has to be: a browser that will not run a module worker is
  // found out by its silence, and only then does the second, larger build of
  // the worker get downloaded.
  const cards = page.getByTestId("document-card");
  await expect(cards).toHaveCount(3, { timeout: 60_000 });
  for (const name of ["paper.tex", "paper.pdf", "thesis.docx"]) {
    await expect(cards.filter({ hasText: name })).toContainText("characters", {
      timeout: 60_000,
    });
  }

  // Read, not merely accepted: the text is what the editor shows.
  await page.getByRole("button", { name: "paper.pdf", exact: true }).click();
  await expect(page.getByTestId("editor")).toContainText("A page of prose in a PDF.");
  await page.keyboard.press("Escape");

  /*
   * And the other direction, asked here for the same reason as the first. A
   * Word file is assembled in that same worker, so on a browser that took the
   * second build of it the assembler is inside a single script with everything
   * else - a different bundle, a different set of globals, and a failure that
   * would show up as a button answering a press with nothing.
   */
  await page.getByRole("button", { name: "thesis.docx", exact: true }).click();
  await page.getByTestId("download-document").click();
  const [saved] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("download-as-docx").click(),
  ]);
  expect(saved.suggestedFilename()).toBe("thesis.docx");
  const stream = await saved.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  // A `.docx` is a zip of XML parts, so the container's own signature is what
  // says a Word file was built rather than markdown given a new extension.
  expect(Buffer.concat(chunks).subarray(0, 2).toString("latin1")).toBe("PK");
});

/**
 * The comparison runs in a worker of its own, so it is asked the same question
 * here: a browser that will not start one shows two texts and never a mark
 * between them, and it does that in silence.
 */
test("the comparison worker starts here too", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("drop-zone")).toBeVisible();
  await page.getByTestId("enter-diff").click();

  await page
    .getByTestId("diff-pane-input")
    .first()
    .setInputFiles({
      name: "paper_v6.tex",
      mimeType: "text/plain",
      buffer: Buffer.from(MANUSCRIPT, "utf8"),
    });
  await page
    .getByTestId("diff-pane-input")
    .nth(1)
    .setInputFiles({
      name: "paper_v7.tex",
      mimeType: "text/plain",
      buffer: Buffer.from(
        MANUSCRIPT.replace("brought as LaTeX", "brought as markdown"),
        "utf8",
      ),
    });

  // The same generosity, and for the same reason: the fallback build is fetched
  // only once the first worker has been silent for its three seconds.
  await expect(page.getByTestId("merge-panes")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("diff-summary")).toContainText("change", {
    timeout: 60_000,
  });
});

/**
 * And the worker that writes the report, asked the same question for the third
 * time. It is the one a person reaches last and cares about most - it makes the
 * file they keep - and it fails the same silent way: a button pressed, a
 * spinner, and no file. It carries the four faces that go inside the PDF, so on
 * a browser that took the second build of it they are inside a single script
 * with everything else.
 */
test("the report worker starts here and writes a PDF", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles({
    name: "paper.tex",
    mimeType: "text/plain",
    buffer: Buffer.from(MANUSCRIPT, "utf8"),
  });
  await expect(page.getByTestId("document-card")).toContainText("characters", {
    timeout: 60_000,
  });

  await page.getByTestId("run").click();
  await expect(page.getByTestId("results-totals")).toBeVisible({ timeout: 60_000 });

  const [report] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("download-report").first().click(),
  ]);
  expect(report.suggestedFilename()).toBe("refscout-findings.pdf");

  const stream = await report.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  const file = Buffer.concat(chunks);
  // The format's own signature, for the same reason the Word file above is
  // checked for a zip: a name proves nothing about what was written.
  expect(file.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  // And the faces really travelled inside it. A report whose fonts did not
  // arrive is a report of empty pages, and it weighs a fraction of this.
  expect(file.length).toBeGreaterThan(400_000);
});

/**
 * The other half of what ships beside a worker. The maps are built - a
 * minified parser is unreadable without them - but they carry a copy of every
 * source the workers import and nothing loads them unless the developer tools
 * are open, so the export is not where they belong. Asked here because this is
 * the file about what the workers are as they are served.
 */
test("the workers ship without their source maps", async ({ request }) => {
  const script = await request.get("/workers/parse.worker.js");
  expect(script.ok()).toBe(true);
  // The comment goes with the file: left behind, it points the one person with
  // the tools open at a 404.
  expect(await script.text()).not.toContain("sourceMappingURL");

  const map = await request.get("/workers/parse.worker.js.map");
  expect(map.status()).toBe(404);
});

/**
 * Every request the mock's service worker takes is handed to the page, and the
 * page is told about it with a message. That message is what this test listens
 * for, so what it collects is exactly what the mock took.
 */
function recordWhatTheMockTakes(): void {
  const taken: string[] = [];
  (window as unknown as { taken: string[] }).taken = taken;
  // A page that is not on a document yet has no service workers to speak of.
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("message", (event: MessageEvent) => {
    const data = event.data as { type?: unknown; payload?: { url?: unknown } } | null;
    if (data?.type === "REQUEST" && typeof data.payload?.url === "string") {
      taken.push(new URL(data.payload.url).pathname);
    }
  });
}

/**
 * The mock answers the API and nothing else, and the files a worker is built
 * from are the case that makes this more than tidiness.
 *
 * A module worker fetches the files it imports before it has started, and
 * those requests are its own. The mock's worker, handed one, asks the browser
 * which tab it came from, and Firefox answers that question about a worker
 * only once the worker has started - which it cannot do until those very files
 * arrive. So in Firefox the module worker never started while the mock was
 * running, and every first document waited out the silence before the larger
 * fallback build was fetched in its place.
 *
 * No engine this suite drives can show that wait itself: the driver's Firefox
 * builds a module worker as a classic one, and Chromium answers the question at
 * once. What every engine can show is whether the mock took such a request at
 * all - and with none taken, there is nothing to wait on.
 */
test("the mock leaves the files the page and its workers are built from to the network", async ({
  page,
}) => {
  await page.addInitScript(recordWhatTheMockTakes);
  await page.goto("/");

  const taken = (): Promise<string[]> =>
    page
      .evaluate(() => (window as unknown as { taken: string[] }).taken)
      // A document that is being replaced has nothing to say yet.
      .catch(() => []);

  // The mock is in control, and the recording works: the first screen's own
  // question about the plan went to it.
  await expect
    .poll(async () => (await taken()).includes("/entitlements"), { timeout: 20_000 })
    .toBe(true);

  // A document read, so the parse worker and the files it imports are fetched
  // while the mock is in control.
  await page.getByTestId("file-input").setInputFiles({
    name: "paper.tex",
    mimeType: "text/plain",
    buffer: Buffer.from(MANUSCRIPT, "utf8"),
  });
  await expect(page.getByTestId("document-card")).toContainText("characters", {
    timeout: 60_000,
  });

  const files = (await taken()).filter((path) =>
    /^\/(workers|_next|pdfjs|fonts)\//.test(path),
  );
  expect(files).toEqual([]);
});

/**
 * The mock's own worker is a worker that has to start too, and the first
 * screen no longer waits for it.
 *
 * It used to: the screen was not drawn until the mock was in control, so that
 * no request could leave for the real address before it. A mock slow to start,
 * or one whose registration never answered, was a tab with nothing in it - on a
 * deployment that runs on the mock, the first thing a visitor saw. Now the
 * screen is drawn at once and the requests are what wait, so the guarantee is
 * kept where it matters and a document can be read in the meantime.
 */
test("the first screen is drawn while the mock has still not started", async ({
  page,
}) => {
  const left: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/(entitlements|auth\/|jobs)/.test(path)) left.push(path);
  });
  // A registration that never answers: the mock never takes control.
  await page.addInitScript(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register = () =>
      new Promise<ServiceWorkerRegistration>(() => undefined);
  });

  await page.goto("/");
  await expect(page.getByTestId("drop-zone")).toBeVisible();

  await page.getByTestId("file-input").setInputFiles({
    name: "paper.tex",
    mimeType: "text/plain",
    buffer: Buffer.from(MANUSCRIPT, "utf8"),
  });
  await expect(page.getByTestId("document-card")).toContainText("characters", {
    timeout: 60_000,
  });

  // And nothing meant for the API went to the address behind it meanwhile.
  expect(left).toEqual([]);
});
