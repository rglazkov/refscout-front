import { describe, expect, it } from "vitest";

import { readSources } from "./utils/source-graph";

/**
 * The type ladder is closed: nine steps, offered as the `text-2xs` to
 * `text-4xl` utilities, and no size in between. A size written as an arbitrary
 * value - `text-[0.6875rem]`, `text-[15px]` - is a tenth step nobody chose, and
 * it is invisible on its own: the page looks fine, and only the rhythm of the
 * whole screen stops adding up, because no two blocks share a step any more.
 *
 * A size relative to the text around it (`text-[0.85em]` for inline code) is
 * not a step of the ladder and is left alone.
 */
const ARBITRARY_SIZE = /\btext-\[\d*\.?\d+(?:rem|px)\]/g;

describe("the type ladder", () => {
  it("has no sizes outside its nine steps", () => {
    const offenders = readSources()
      .filter((file) => !file.path.startsWith("src/test/"))
      .flatMap((file) =>
        [...file.text.matchAll(ARBITRARY_SIZE)].map(
          (match) => `${file.path}: ${match[0]}`,
        ),
      );
    expect(offenders).toEqual([]);
  });
});
