import { expect, type CDPSession, type Page } from "@playwright/test";

import { PASTE_BUTTON } from "./intake";
import { READING_MS } from "./reading";

/**
 * Every control that takes the shared shape: buttons, toggle chips and the
 * positions of a segmented switch.
 */
export const CONTROLS = ".control-shape, .segment";

/** What a state is allowed to change, and what it is not, read off one control. */
export type ControlBox = {
  readonly name: string;
  readonly segment: boolean;
  readonly selected: boolean;
  readonly link: boolean;
  readonly width: number;
  readonly height: number;
  readonly border: string;
  readonly corners: readonly string[];
  readonly film: string;
  /** The width of the switch a segment belongs to; null for anything else. */
  readonly group: number | null;
};

/**
 * Reads the control at `index` once every transition on it and on its group has
 * settled, so what is measured is the state and not a frame of the movement
 * into it. Null when the control is not on the screen.
 */
async function readControl(page: Page, index: number): Promise<ControlBox | null> {
  return page.evaluate(
    async ({ selector, index }) => {
      const element = document.querySelectorAll<HTMLElement>(selector)[index];
      if (element === undefined || !element.checkVisibility()) return null;
      const group = element.closest<HTMLElement>(".segmented");
      // Reading a style makes the browser apply the forced state now, which is
      // what starts the transitions that are then waited for.
      void getComputedStyle(element).borderRadius;
      const moving = (group ?? element).getAnimations({ subtree: true });
      await Promise.all(moving.map((animation) => animation.finished.catch(() => null)));

      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) return null;
      const style = getComputedStyle(element);
      return {
        name:
          element.dataset.testid ??
          element.getAttribute("aria-label") ??
          (element.textContent ?? "").trim().slice(0, 40),
        segment: element.classList.contains("segment"),
        selected:
          element.getAttribute("aria-pressed") === "true" ||
          element.hasAttribute("data-on"),
        link: element.dataset.variant === "link",
        width: box.width,
        height: box.height,
        border: [
          style.borderTopWidth,
          style.borderRightWidth,
          style.borderBottomWidth,
          style.borderLeftWidth,
        ].join(" "),
        corners: [
          style.borderTopLeftRadius,
          style.borderTopRightRadius,
          style.borderBottomRightRadius,
          style.borderBottomLeftRadius,
        ],
        film: style.getPropertyValue("--state-film").trim(),
        group: group === null ? null : group.getBoundingClientRect().width,
      };
    },
    { selector: CONTROLS, index },
  );
}

/**
 * Puts each control on the page in a state and reads it there and at rest.
 *
 * The state is forced through the browser's own inspector protocol rather than
 * by pointing and pressing. A real press ends in a click, and a click on every
 * button of a screen opens its dialogues, starts its runs and leaves the page;
 * a forced `:active` is the same style rule matched by the same element, with
 * nothing performed.
 */
export async function eachControlIn(
  page: Page,
  state: "hover" | "active",
): Promise<Array<{ readonly rest: ControlBox; readonly moved: ControlBox }>> {
  // The header draws its account control again once the page knows who is
  // signed in. Replaced between being put in a state and let out of it, the
  // control is no longer there to be let out, so the answer is waited for.
  await expect(page.locator("header").getByTestId("account-link")).toHaveText("Account", {
    timeout: READING_MS,
  });
  const cdp: CDPSession = await page.context().newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  // The pointer is taken off whatever was last clicked to reach this screen,
  // or that control would be measured at rest while it is still under it.
  await page.mouse.move(0, 0);
  const count = await page.locator(CONTROLS).count();

  const measured: Array<{ rest: ControlBox; moved: ControlBox }> = [];
  for (let index = 0; index < count; index += 1) {
    const rest = await readControl(page, index);
    if (rest === null) continue;
    // Looked up afresh for every control: a node's id lasts only until the
    // part of the page holding it is drawn again.
    const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
    const { nodeIds } = await cdp.send("DOM.querySelectorAll", {
      nodeId: root.nodeId,
      selector: CONTROLS,
    });
    const nodeId = nodeIds[index];
    if (nodeId === undefined) continue;
    await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [state] });
    const moved = await readControl(page, index);
    await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] });
    await readControl(page, index);
    if (moved !== null) measured.push({ rest, moved });
  }
  await cdp.detach();
  return measured;
}

/** A manuscript on the screen, read to the end, with its card's settings open. */
export async function openADocumentCard(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles({
    name: "paper.tex",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "\\documentclass{article}\n\\begin{document}\nDense retrieval.\n\\end{document}\n",
      "utf8",
    ),
  });
  await expect(page.getByTestId("document-card")).toContainText("characters", {
    timeout: READING_MS,
  });
  await page.getByRole("button", { name: "Configure" }).click();
}

/** The screens that between them carry every kind of control the product has. */
export const SCREENS: ReadonlyArray<{
  readonly name: string;
  readonly open: (page: Page) => Promise<void>;
}> = [
  {
    name: "the first screen",
    open: async (page) => {
      await page.goto("/");
    },
  },
  { name: "a document card with its settings", open: openADocumentCard },
  {
    name: "the paste dialogue",
    open: async (page) => {
      await page.goto("/");
      await page.getByRole("button", { name: PASTE_BUTTON }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
    },
  },
];
