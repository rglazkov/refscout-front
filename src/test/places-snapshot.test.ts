import { afterEach, describe, expect, it, vi } from "vitest";

import { type ModuleId, type ModuleResult, type Place, asDocOffset } from "@/lib/domain";

/**
 * What a row of findings is handed when it asks for its places, across passes
 * of the resolver.
 *
 * A row redraws when the list it is handed is a different list. A card of a
 * dissertation holds fifteen hundred rows, a pass arrives as a message from the
 * resolver - where React draws at once and in one piece - and every check that
 * answers is a pass of its own. So the list has to stay the same list until
 * something about this finding's places has changed: otherwise each pass is
 * every row drawn again, seconds of a frozen tab in a slower engine.
 */
const answered = vi.hoisted((): { places: Record<string, readonly Place[]> } => ({
  places: {},
}));

vi.mock("@/workers", () => ({
  resolvePlaces: () =>
    Promise.resolve({
      places: answered.places,
      counts: {
        exact: 0,
        relocated: 0,
        derived: 0,
        none: 0,
        lost: 0,
        folded: 0,
        overBudget: 0,
      },
    }),
}));
vi.mock("@/lib/normalize", () => ({ anchoringOf: () => ({ anchored: true }) }));
vi.mock("@/lib/telemetry", () => ({ track: () => undefined }));

const { forgetPlaces, placesOfIssue, resolveBody } = await import("@/lib/anchor");

function answer(module: ModuleId, issueIds: readonly string[]): ModuleResult {
  return {
    module,
    docId: "doc",
    attempt: 1,
    offsetUnit: "codepoint",
    issues: issueIds.map((issueId) => ({ issueId, anchors: [] })),
    artifacts: [],
    texts: [],
  } as unknown as ModuleResult;
}

function exactAt(from: number, to: number): Place {
  return {
    status: "exact",
    docId: "doc",
    anchor: asDocOffset(from),
    range: { from: asDocOffset(from), to: asDocOffset(to) },
    quote: "\\cite{gap1}",
  };
}

async function pass(result: ModuleResult, places: Record<string, readonly Place[]>) {
  answered.places = places;
  resolveBody(result);
  await vi.waitFor(() => {
    expect(placesOfIssue("doc", result.module, Object.keys(places)[0] ?? "")).toEqual(
      Object.values(places)[0],
    );
  });
}

afterEach(() => forgetPlaces());

describe("the places a row of findings is handed", () => {
  it("are the same list after a pass over another check's answer", async () => {
    await pass(answer("bibcheck", ["a"]), { a: [exactAt(10, 21)] });
    const before = placesOfIssue("doc", "bibcheck", "a");

    await pass(answer("glossary", ["g"]), { g: [exactAt(40, 45)] });

    expect(placesOfIssue("doc", "bibcheck", "a")).toBe(before);
  });

  it("are the same list after a pass that put the finding where it already was", async () => {
    await pass(answer("bibcheck", ["a"]), { a: [exactAt(10, 21)] });
    const before = placesOfIssue("doc", "bibcheck", "a");

    // A new object with the same place in it, which is what every pass builds.
    await pass(answer("bibcheck", ["a"]), { a: [exactAt(10, 21)] });

    expect(placesOfIssue("doc", "bibcheck", "a")).toBe(before);
  });

  it("are a new list once the finding has moved", async () => {
    await pass(answer("bibcheck", ["a"]), { a: [exactAt(10, 21)] });
    const before = placesOfIssue("doc", "bibcheck", "a");

    await pass(answer("bibcheck", ["a"]), { a: [exactAt(12, 23)] });

    const after = placesOfIssue("doc", "bibcheck", "a");
    expect(after).not.toBe(before);
    expect(after[0]?.range?.from).toBe(12);
  });
});
