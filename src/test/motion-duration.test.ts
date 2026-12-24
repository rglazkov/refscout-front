import { describe, expect, it } from "vitest";

import { durationMs } from "@/features/intake/drop-overlay";

/**
 * A time token read from the stylesheet keeps its unit. The source says
 * `260ms`; the production build's minifier writes the same value as `.26s`, and
 * a reader that took only the number made the layer over the page grow in a
 * quarter of a millisecond - in every engine, and only in the build.
 */
describe("a time token read into milliseconds", () => {
  it("reads milliseconds as written", () => {
    expect(durationMs("260ms", 0)).toBe(260);
  });

  it("reads seconds as the minified build writes them", () => {
    expect(durationMs(".26s", 0)).toBeCloseTo(260);
    expect(durationMs("0.14s", 0)).toBeCloseTo(140);
    expect(durationMs(" 1s ", 0)).toBe(1000);
  });

  it("falls back when there is no time to read", () => {
    expect(durationMs("", 140)).toBe(140);
    expect(durationMs("fast", 140)).toBe(140);
    expect(durationMs("260", 140)).toBe(140);
  });
});
