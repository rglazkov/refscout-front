import { expect, test } from "@playwright/test";

import { eachControlIn, SCREENS } from "../support/controls";

/**
 * A press changes a control's colour and corners and nothing else.
 *
 * Every button, chip and switch position on the screen is pressed in turn and
 * measured at rest and pressed. The box must be the same in both - height,
 * border, and the width of a button or of the switch a position belongs to - or
 * the controls beside it move under the person's finger. The corners must land
 * exactly where the shape says: a button pulls in to 12 px, a toggle that is on
 * to 8 px, and a pressed switch position becomes a whole pill. And the press
 * film must be laid on, or the press has no colour of its own.
 *
 * It runs on both widths, because a narrow screen is where a control that grew
 * would push its neighbours onto the next line.
 */
for (const screen of SCREENS) {
  test(`pressing changes only colour and corners: ${screen.name}`, async ({ page }) => {
    await screen.open(page);
    const controls = await eachControlIn(page, "active");
    expect(controls.length).toBeGreaterThan(0);

    for (const { rest, moved } of controls) {
      const name = `"${rest.name}"`;
      expect(moved.height, `${name} keeps its height`).toBe(rest.height);
      expect(moved.border, `${name} keeps its border`).toBe(rest.border);
      expect(moved.film, `${name} lays the press film`).not.toBe(rest.film);

      if (rest.segment) {
        // A pressed position widens at its neighbours' expense; the switch as
        // a whole does not.
        expect(
          Math.abs((moved.group ?? 0) - (rest.group ?? 0)),
          `${name}: its switch keeps its width`,
        ).toBeLessThan(0.5);
        expect(moved.corners, `${name} becomes a whole pill`).toEqual(
          Array(4).fill(`${rest.height / 2}px`),
        );
        continue;
      }

      expect(moved.width, `${name} keeps its width`).toBe(rest.width);
      if (rest.link) continue;
      expect(moved.corners, `${name} pulls its corners in`).toEqual(
        Array(4).fill(rest.selected ? "8px" : "12px"),
      );
    }
  });
}
