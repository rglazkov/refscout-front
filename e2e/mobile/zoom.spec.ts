import { expect, test, type Page } from "@playwright/test";

import { READING_MS } from "../support/reading";

/**
 * The product on a phone that is zoomed in.
 *
 * Zooming a page to 125% makes the page a fifth narrower and leaves everything
 * on it the size it was, so a phone 390 pixels wide lays the page out on 312.
 * The widths here are what common phones come to at 125%, 150% and 200%. The
 * other way of making a page larger is a larger base size of the text, where the
 * window stays as wide as it was and everything in it grows.
 *
 * In both, a page that is wider than its window is the failure: it scrolls
 * sideways, the header loses its last control past the edge, and a dialogue is
 * laid out on the wider page with its buttons outside the screen.
 */
const CONDITIONS = [
  { name: "390 px at 125%", width: 312, base: 16 },
  { name: "360 px at 125%", width: 288, base: 16 },
  { name: "360 px at 150%", width: 240, base: 16 },
  { name: "412 px at 200%", width: 206, base: 16 },
  { name: "390 px with the text at 125%", width: 390, base: 20 },
] as const;

const PAGES = [
  "/features/",
  "/features/bibcheck/",
  "/guides/",
  "/pricing/",
  "/mcp/",
  "/privacy/",
  "/terms/",
  "/ai-use/",
  "/account/",
] as const;

const MANUSCRIPT = `\\documentclass{article}
\\begin{document}
Dense retrieval is usually left to a frozen encoder.
\\bibliography{refs}
\\end{document}
`;

const NAME = "a-manuscript-with-a-long-name.tex";

/**
 * What a person could not reach or read: controls past the edge of the window
 * or cut off by the card they stand in, and the page itself when it is wider
 * than the window. What stands inside a strip that scrolls on its own is
 * reached by scrolling it.
 */
async function outside(page: Page): Promise<readonly string[]> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const scrolls = (element: Element): boolean => {
      for (let up = element.parentElement; up !== null; up = up.parentElement) {
        if (up === document.body) return false;
        const { overflowX } = getComputedStyle(up);
        if (/auto|scroll/.test(overflowX) && up.scrollWidth > up.clientWidth) return true;
      }
      return false;
    };
    // How far to the right a control can be seen: to the edge of the window, or
    // to the edge of the nearest box that cuts off what does not fit in it.
    const edge = (element: Element): number => {
      let right = width;
      for (let up = element.parentElement; up !== null; up = up.parentElement) {
        if (up === document.body) break;
        if (/hidden|clip/.test(getComputedStyle(up).overflowX)) {
          right = Math.min(right, up.getBoundingClientRect().right);
        }
      }
      return right;
    };
    const found: string[] = [];
    if (document.documentElement.scrollWidth > width) {
      found.push(`the page is ${document.documentElement.scrollWidth} wide`);
    }
    for (const control of document.querySelectorAll<HTMLElement>(
      "button, a, input, select, [role=combobox]",
    )) {
      if (!control.checkVisibility() || control.closest("[inert]") !== null) continue;
      const box = control.getBoundingClientRect();
      if (box.width < 2 || scrolls(control)) continue;
      if (box.left < -1 || box.right > edge(control) + 1) {
        const label = control.getAttribute("aria-label") ?? control.textContent ?? "";
        found.push(`${label.trim()}: ${Math.round(box.left)}..${Math.round(box.right)}`);
      }
    }
    return found;
  });
}

/**
 * What the header's pill does not hold: a control that sticks out of it, stands
 * on a line of its own or touches the one before it.
 */
async function loose(page: Page): Promise<readonly string[]> {
  return page.locator("header").evaluate((header) => {
    const pill = header.getBoundingClientRect();
    const boxes = [...header.querySelectorAll<HTMLElement>("a, button")]
      .filter((control) => control.checkVisibility())
      .map((control) => ({
        name: control.textContent || control.getAttribute("aria-label") || "",
        box: control.getBoundingClientRect(),
      }));
    return boxes
      .filter(
        ({ box }, index) =>
          box.top < pill.top ||
          box.bottom > pill.bottom ||
          box.right > pill.right ||
          box.left < (boxes[index - 1]?.box.right ?? pill.left),
      )
      .map(({ name }) => name);
  });
}

for (const { name, width, base } of CONDITIONS) {
  test.describe(name, () => {
    test.use({ viewport: { width, height: 700 } });

    test.beforeEach(async ({ page }) => {
      if (base === 16) return;
      await page.addInitScript((size) => {
        document.addEventListener("DOMContentLoaded", () => {
          document.documentElement.style.fontSize = `${size}px`;
        });
      }, base);
    });

    test("every page fits the window", async ({ page }) => {
      for (const path of PAGES) {
        await page.goto(path);
        // The name of the account replaces "Sign in" and is the longer word.
        await expect(page.locator("header").getByTestId("account-link")).toHaveText(
          "Account",
          { timeout: READING_MS },
        );
        expect(await outside(page), path).toEqual([]);
        expect(await loose(page), path).toEqual([]);
      }
    });

    test("the way from an empty screen to the results fits it too", async ({ page }) => {
      const fits = (where: string) =>
        expect.poll(() => outside(page), { message: where }).toEqual([]);

      await page.goto("/");
      await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: READING_MS });
      await fits("the first screen");
      // The longest word of the heading stays in one piece.
      const lines = await page.locator("h1").evaluate((heading) => {
        const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
          const at = node.textContent?.indexOf("manuscript") ?? -1;
          if (at < 0) continue;
          const range = document.createRange();
          range.setStart(node, at);
          range.setEnd(node, at + "manuscript".length);
          return range.getClientRects().length;
        }
        return 0;
      });
      expect(lines).toBe(1);

      await page.getByTestId("file-input").setInputFiles({
        name: NAME,
        mimeType: "text/plain",
        buffer: Buffer.from(MANUSCRIPT, "utf8"),
      });
      const card = page.getByTestId("document-card");
      await expect(card).toContainText("characters", { timeout: READING_MS });
      await fits("the buffer");

      // The name wraps beside the bin rather than running under it.
      const opener = card.getByRole("button", { name: NAME, exact: true });
      const words = await opener.evaluate((button) => {
        const range = document.createRange();
        range.selectNodeContents(button);
        return range.getBoundingClientRect().right;
      });
      const bin = await card
        .getByRole("button", { name: `Remove ${NAME}` })
        .boundingBox();
      expect(words).toBeLessThanOrEqual((bin?.x ?? 0) + 1);

      await page.getByRole("button", { name: "Configure" }).click();
      await fits("the settings of a document");

      await opener.click();
      await expect(page.getByTestId("editor")).toBeVisible();
      await fits("the editor");
      await page.getByRole("button", { name: "Done" }).click();

      await page.getByTestId("run").click();
      await expect(page.getByTestId("results-totals")).toBeVisible({
        timeout: READING_MS,
      });
      await fits("the results");
      await page
        .getByRole("button", { name: /Open \(/ })
        .first()
        .click();
      await expect(page.getByTestId("finding-rows").first()).toBeVisible();
      await fits("an opened check");
    });

    test("the paste overlay, Scout and DiffChecker fit it", async ({ page }) => {
      const fits = (where: string) =>
        expect.poll(() => outside(page), { message: where }).toEqual([]);

      await page.goto("/");
      await page.getByRole("button", { name: "No file? Paste your text" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await fits("the paste overlay");
      for (const mode of ["enter-scout", "enter-diff"]) {
        await page.goto("/");
        await page.getByTestId(mode).click();
        await fits(mode);
      }
    });
  });
}
