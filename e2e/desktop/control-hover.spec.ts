import { expect, test } from "@playwright/test";

import { eachControlIn, SCREENS } from "../support/controls";

/**
 * Hover changes a control's colour and nothing else - not its box, not its
 * corners.
 *
 * It lives here rather than in `shared` because hover is a state a touch screen
 * does not have: the hover rules sit behind `@media (hover: hover)`, so on a
 * phone they are not there at all. A test for a state a width does not have
 * belongs to the width that has it.
 */
for (const screen of SCREENS) {
  test(`hover changes only colour: ${screen.name}`, async ({ page }) => {
    await screen.open(page);
    const controls = await eachControlIn(page, "hover");
    expect(controls.length).toBeGreaterThan(0);

    for (const { rest, moved } of controls) {
      const name = `"${rest.name}"`;
      expect(moved.height, `${name} keeps its height`).toBe(rest.height);
      expect(moved.width, `${name} keeps its width`).toBe(rest.width);
      expect(moved.border, `${name} keeps its border`).toBe(rest.border);
      expect(moved.corners, `${name} keeps its corners`).toEqual(rest.corners);
      // A link set as a button answers the pointer with an underline instead.
      if (!rest.link) {
        expect(moved.film, `${name} lays the hover film`).not.toBe(rest.film);
      }
    }
  });
}
