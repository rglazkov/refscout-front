import { expect, test, type Page } from "@playwright/test";

import { READING_MS } from "../support/reading";

/**
 * A file over the window: the drop zone stretches over the whole page, and a
 * file let go anywhere on it reaches the buffer by the path a chosen file
 * takes. Drag and drop is a pointer's business, so this lives with the wide
 * screen; it runs in the second engine as well, because what a drag delivers
 * and in what order is the browser's answer, not ours.
 *
 * The drag is synthesised: a driver cannot carry a file from outside the
 * browser. The events are the ones a real drag fires, with a real file in them.
 */
const MANUSCRIPT = `\\documentclass{article}
\\begin{document}
Dense retrieval is usually left to a frozen encoder.
\\end{document}
`;

/** Starts a drag over the page carrying a file, or only text. */
async function dragIn(
  page: Page,
  carrying: "file" | "text",
  name = "corner.tex",
): Promise<void> {
  await page.evaluate(
    ({ carrying, manuscript, name }) => {
      const data = new DataTransfer();
      if (carrying === "file") {
        data.items.add(new File([manuscript], name, { type: "text/plain" }));
      } else {
        data.setData("text/plain", "a selected sentence");
      }
      (window as unknown as { drag: DataTransfer }).drag = data;
      document.body.dispatchEvent(
        new DragEvent("dragenter", {
          bubbles: true,
          cancelable: true,
          dataTransfer: data,
        }),
      );
    },
    { carrying, manuscript: MANUSCRIPT, name },
  );
}

/** Lets the drag go at a point of the window. */
async function dropAt(page: Page, x: number, y: number): Promise<string> {
  return page.evaluate(
    ({ x, y }) => {
      const data = (window as unknown as { drag: DataTransfer }).drag;
      const target = document.elementFromPoint(x, y);
      if (target === null) return "nothing";
      const init = {
        bubbles: true,
        cancelable: true,
        dataTransfer: data,
        clientX: x,
        clientY: y,
      };
      target.dispatchEvent(new DragEvent("dragover", init));
      target.dispatchEvent(new DragEvent("drop", init));
      return target.getAttribute("data-testid") ?? target.tagName;
    },
    { x, y },
  );
}

/** The layer has finished growing: it covers the window and takes the pointer everywhere. */
async function settled(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.getByTestId("drop-overlay").evaluate((layer) => layer.getAnimations().length),
    )
    .toBe(0);
}

test("a file dropped in a corner of the page reaches the buffer", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: READING_MS });

  await dragIn(page, "file");
  const layer = page.getByTestId("drop-overlay");
  await expect(layer).toBeVisible();
  await expect(layer).toHaveAttribute("aria-hidden", "true");
  await settled(page);

  // The top left corner is the header, far from the zone: the layer over it
  // is what takes the drop.
  expect(await dropAt(page, 4, 4)).toBe("drop-overlay");

  await expect(layer).toHaveCount(0);
  const card = page.getByTestId("document-card");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("corner.tex");
  await expect(card).toContainText("characters", { timeout: READING_MS });
});

test("the layer grows and folds on the clock of the motion tokens", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: READING_MS });

  // What each movement lasts, as the stylesheet of this build says it. A
  // computed transition duration is always in seconds, whatever the source or
  // the minifier wrote, so the test reads the tokens in one known unit and
  // knows no values of its own.
  const tokens = await page.evaluate(() => {
    const probe = document.createElement("div");
    document.body.append(probe);
    const read = (name: string) => {
      probe.style.transitionDuration = `var(${name})`;
      return Number.parseFloat(getComputedStyle(probe).transitionDuration) * 1000;
    };
    const result = { grow: read("--motion-morph"), fold: read("--motion-exit") };
    probe.remove();
    return result;
  });
  expect(tokens.grow).toBeGreaterThan(0);
  expect(tokens.fold).toBeGreaterThan(0);

  // The growth starts as the layer is put in the page; it is read at that
  // moment, before a frame can finish it.
  const grow = await page.evaluate(
    ({ manuscript }) =>
      new Promise<number>((done) => {
        const watch = new MutationObserver(() => {
          const layer = document.querySelector("[data-testid=drop-overlay]");
          if (layer === null) return;
          watch.disconnect();
          const timing = layer.getAnimations()[0]?.effect?.getComputedTiming();
          done(Number(timing?.duration ?? 0));
        });
        watch.observe(document.body, { childList: true, subtree: true });
        const data = new DataTransfer();
        data.items.add(new File([manuscript], "clock.tex", { type: "text/plain" }));
        document.body.dispatchEvent(
          new DragEvent("dragenter", {
            bubbles: true,
            cancelable: true,
            dataTransfer: data,
          }),
        );
      }),
    { manuscript: MANUSCRIPT },
  );
  expect(grow).toBeCloseTo(tokens.grow, 0);
  await settled(page);

  // The fold starts on the key that calls it.
  const fold = await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    const layer = document.querySelector("[data-testid=drop-overlay]");
    const timing = layer?.getAnimations()[0]?.effect?.getComputedTiming();
    return Number(timing?.duration ?? 0);
  });
  expect(fold).toBeCloseTo(tokens.fold, 0);
  await expect(page.getByTestId("drop-overlay")).toHaveCount(0);
});

test("Esc folds the layer back without taking anything", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: READING_MS });

  await dragIn(page, "file");
  await expect(page.getByTestId("drop-overlay")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("drop-overlay")).toHaveCount(0);
  await expect(page.getByTestId("document-card")).toHaveCount(0);
});

test("a drag of text is not a file and does not open the layer", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: READING_MS });

  await dragIn(page, "text");
  // Two frames: long enough for a layer that was going to open to be there.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  await expect(page.getByTestId("drop-overlay")).toHaveCount(0);
});

test("the strip over a filled buffer takes a file over the window too", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: READING_MS });
  await dragIn(page, "file");
  await settled(page);
  await dropAt(page, 4, 4);
  await expect(page.getByTestId("drop-zone")).toHaveAttribute("data-compact", "");

  await dragIn(page, "file", "other-corner.tex");
  await expect(page.getByTestId("drop-overlay")).toBeVisible();
  await settled(page);
  const width = page.viewportSize()?.width ?? 0;
  await dropAt(page, width - 4, 4);
  await expect(page.getByTestId("document-card")).toHaveCount(2);
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the layer appears whole, without growing", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: READING_MS });

    await dragIn(page, "file");
    const layer = page.getByTestId("drop-overlay");
    await expect(layer).toBeVisible();
    expect(await layer.evaluate((element) => element.getAnimations().length)).toBe(0);
    expect(await dropAt(page, 4, 4)).toBe("drop-overlay");
    await expect(page.getByTestId("document-card")).toHaveCount(1);
  });
});
