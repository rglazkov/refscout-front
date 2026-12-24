import { expect, test } from "@playwright/test";

import { askBeforeNewCheck } from "../support/new-check";

/**
 * How the answers of a dialogue sit on a screen wide enough to put them in a
 * row.
 *
 * They are read against each other, so they belong on one line: a question
 * whose answers are on separate lines has to be re-read before it can be
 * answered. On a narrow screen there is no room for a row and they stack, which
 * is the narrow suite's business.
 */
test("the two answers of a dialogue stay side by side", async ({ page }) => {
  const dialog = await askBeforeNewCheck(page);

  const apart = await dialog.evaluate((panel) => {
    const named = (text: string) =>
      [...panel.querySelectorAll<HTMLElement>("button")]
        .find((button) => (button.textContent ?? "").includes(text))
        ?.getBoundingClientRect();
    const keep = named("Keep everything");
    const remove = named("Delete it and start a new check");
    return keep === undefined || remove === undefined
      ? null
      : Math.abs(keep.top - remove.top);
  });
  expect(apart).not.toBeNull();
  expect(apart ?? 99).toBeLessThan(2);
});
