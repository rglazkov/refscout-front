import { expect, test, type Page } from "@playwright/test";

/**
 * The first document arriving. The drop zone leaves the right-hand column of
 * the first screen for the strip above the list, the first screen folds away
 * around it, and the whole of that is one movement: the same zone, travelling
 * through the places in between, on the clock the first screen folds on - and
 * then the focus is on the document that came in.
 */
const MANUSCRIPT = `\\documentclass{article}
\\begin{document}
Dense retrieval is usually left to a frozen encoder.
\\end{document}
`;

type Frame = {
  readonly same: boolean;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly flying: boolean;
};

/** Marks the zone, so a zone drawn afresh in its place is told apart from the same one moved. */
async function markZone(page: Page): Promise<void> {
  await page.getByTestId("drop-zone").evaluate((zone) => {
    (zone as HTMLElement & { marked?: boolean }).marked = true;
  });
}

/** Records the zone on every frame until `stopRecording` is called. */
async function startRecording(page: Page): Promise<void> {
  await page.evaluate(() => {
    const frames: Frame[] = [];
    const store = window as unknown as { frames: Frame[]; recording: boolean };
    store.frames = frames;
    store.recording = true;
    const step = () => {
      const zone = document.querySelector<HTMLElement & { marked?: boolean }>(
        "[data-testid=drop-zone]",
      );
      if (zone !== null) {
        const box = zone.getBoundingClientRect();
        frames.push({
          same: zone.marked === true,
          left: box.left,
          top: box.top,
          width: box.width,
          height: box.height,
          flying: zone.style.position === "fixed",
        });
      }
      if (store.recording) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

async function stopRecording(page: Page): Promise<Frame[]> {
  return page.evaluate(() => {
    const store = window as unknown as { frames: Frame[]; recording: boolean };
    store.recording = false;
    return store.frames;
  });
}

async function dropManuscript(page: Page): Promise<void> {
  await page.getByTestId("file-input").setInputFiles({
    name: "paper.tex",
    mimeType: "text/plain",
    buffer: Buffer.from(MANUSCRIPT, "utf8"),
  });
}

/** The zone has come to rest: in the strip, back in the flow, nothing left of the flight. */
async function landedInStrip(page: Page): Promise<void> {
  const zone = page.getByTestId("zone-strip").getByTestId("drop-zone");
  await expect(zone).toBeVisible();
  await expect(zone).toHaveAttribute("data-compact", "");
  await expect
    .poll(() => zone.evaluate((element) => (element as HTMLElement).style.position))
    .toBe("");
}

test("the zone travels to the strip as one movement, and the focus lands on the document", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("drop-zone")).toBeVisible();
  await expect(page.locator("#first-screen-zone [data-testid=drop-zone]")).toBeVisible();

  // The first screen folds and fades on one duration and one curve - the ones
  // the zone travels on - so nothing in the change starts or stops on a clock
  // of its own.
  const timing = await page
    .locator(".workspace-empty-only")
    .first()
    .evaluate((fold) => {
      const style = getComputedStyle(fold);
      return {
        durations: style.transitionDuration.split(",").map((value) => value.trim()),
        curves: style.transitionTimingFunction
          .split(/,(?![^(]*\))/)
          .map((value) => value.trim()),
      };
    });
  expect(new Set(timing.durations)).toEqual(new Set(["0.2s"]));
  expect(new Set(timing.curves).size).toBe(1);

  /*
   * The movement is recorded ten times slower than it plays. The zone reads its
   * progress off the fold, so stretching the fold stretches the whole of it and
   * nothing else changes. At full speed the flight is two hundred milliseconds,
   * and a busy machine can go longer than that without drawing a frame: the
   * recording then holds the start and the landing, and says nothing about the
   * places in between, which are what is being asked about.
   */
  await page.addStyleTag({ content: ":root { --motion-slow: 2s !important; }" });

  await markZone(page);
  await startRecording(page);
  await dropManuscript(page);
  await expect(page.getByTestId("document-card")).toHaveCount(1);
  await landedInStrip(page);
  const frames = await stopRecording(page);

  // The same zone the whole way: never drawn afresh, never missing for a frame.
  expect(frames.length).toBeGreaterThan(0);
  expect(frames.every((frame) => frame.same)).toBe(true);

  // It flew, and it flew through the places in between rather than appearing
  // at the far end: there are frames of the flight, and from the first of them
  // to the last it only ever comes closer to where it lands.
  const flight = frames.filter((frame) => frame.flying);
  expect(flight.length).toBeGreaterThan(1);
  const landing = frames.at(-1);
  if (landing === undefined) throw new Error("no frame was recorded");
  const distance = (frame: Frame) =>
    Math.hypot(
      frame.left - landing.left,
      frame.top - landing.top,
      frame.width - landing.width,
      frame.height - landing.height,
    );
  const start = distance(flight[0] ?? landing);
  expect(start).toBeGreaterThan(20);
  for (let index = 1; index < flight.length; index += 1) {
    expect(distance(flight[index] ?? landing)).toBeLessThanOrEqual(
      distance(flight[index - 1] ?? landing) + 3,
    );
  }
  expect(
    flight.some((frame) => {
      const left = distance(frame);
      return left > start * 0.1 && left < start * 0.9;
    }),
  ).toBe(true);

  // The control that brought the file in has gone with the first screen; the
  // next thing to do is about the document, and the focus is there.
  await expect(
    page
      .getByTestId("document-card")
      .getByRole("button", { name: "paper.tex", exact: true }),
  ).toBeFocused();
});

test("the last document leaving sends the same zone back to the first screen", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("drop-zone")).toBeVisible();
  await markZone(page);
  await dropManuscript(page);
  await landedInStrip(page);

  await page.getByRole("button", { name: "Remove paper.tex" }).click();
  await page.getByTestId("remove-confirm").getByTestId("confirm-destructive").click();

  const zone = page.locator("#first-screen-zone [data-testid=drop-zone]");
  await expect(zone).toBeVisible();
  await expect(zone).not.toHaveAttribute("data-compact");
  await expect
    .poll(() => zone.evaluate((element) => (element as HTMLElement).style.position))
    .toBe("");
  expect(
    await zone.evaluate(
      (element) => (element as HTMLElement & { marked?: boolean }).marked,
    ),
  ).toBe(true);
  // The strip has closed behind it, and the list has folded away and gone.
  await expect
    .poll(() =>
      page
        .getByTestId("zone-strip")
        .evaluate((strip) => strip.getBoundingClientRect().height),
    )
    .toBe(0);
  await expect(page.getByTestId("document-card")).toHaveCount(0);
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the zone is in the strip at once, and the focus is on the document", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("drop-zone")).toBeVisible();
    await markZone(page);
    await startRecording(page);
    await dropManuscript(page);
    await landedInStrip(page);
    const frames = await stopRecording(page);

    expect(frames.every((frame) => frame.same)).toBe(true);
    expect(frames.some((frame) => frame.flying)).toBe(false);
    await expect(
      page
        .getByTestId("document-card")
        .getByRole("button", { name: "paper.tex", exact: true }),
    ).toBeFocused();
  });
});
