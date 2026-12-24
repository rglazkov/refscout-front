import { describe, expect, it } from "vitest";

import { type CheckedReference, type Issue, type Severity } from "@/lib/domain";
import {
  filterChoices,
  findingLines,
  findingsIn,
  referenceLines,
  referenceRows,
  strongest,
  verdictCounts,
  visibleFindings,
  visibleReferences,
} from "@/features/results/findings-view";
import { NO_FILTER } from "@/stores";

/**
 * The layout of one check's findings: groups of one kind, and the filters over
 * them. Both are views, so the property every test here comes back to is that
 * nothing found is lost - the lines of a list always stand for exactly the
 * findings that were handed to it.
 */
function finding(id: string, code: string, severity: Severity = "warning"): Issue {
  return {
    issueId: id,
    serverId: id,
    code,
    severity,
    titleKey: `check.${code.toLowerCase()}`,
    anchors: [],
    evidence: [],
    actions: [],
  };
}

const closed = () => false;

describe("groups of findings of one kind", () => {
  it("folds two or more findings of one code into one line where the first stood", () => {
    const issues = [
      finding("a", "RETRACTED", "critical"),
      finding("b", "MISSING"),
      finding("c", "UNCITED"),
      finding("d", "MISSING"),
      finding("e", "MISSING"),
    ];
    const lines = findingLines(issues, closed);
    expect(
      lines.map((line) =>
        line.kind === "group" ? `group:${line.code}` : line.issue.issueId,
      ),
    ).toEqual(["a", "group:MISSING", "c"]);
    const group = lines[1];
    expect(
      group?.kind === "group" ? group.issues.map((issue) => issue.issueId) : [],
    ).toEqual(["b", "d", "e"]);
  });

  it("leaves a kind that occurs once as an ordinary line", () => {
    const lines = findingLines([finding("a", "ONE"), finding("b", "TWO")], closed);
    expect(lines.every((line) => line.kind === "single")).toBe(true);
  });

  it("opens a group into its findings, one line each, standing together where the group stood", () => {
    const issues = [
      finding("a", "MISSING"),
      finding("b", "UNCITED"),
      finding("c", "MISSING"),
      finding("d", "UNCITED"),
    ];
    const lines = findingLines(issues, (code) => code === "MISSING");
    expect(
      lines.map((line) =>
        line.kind === "group" ? `group:${line.code}` : line.issue.issueId,
      ),
    ).toEqual(["a", "c", "group:UNCITED"]);
  });

  it("stands for every finding it was given, opened or not, at dissertation scale", () => {
    const issues = Array.from({ length: 5000 }, (_, index) =>
      finding(`f${index}`, `KIND_${index % 7}`, index % 3 === 0 ? "critical" : "warning"),
    );
    expect(findingsIn(findingLines(issues, closed))).toBe(issues.length);
    expect(findingsIn(findingLines(issues, () => true))).toBe(issues.length);
    expect(findingLines(issues, () => true)).toHaveLength(issues.length);
  });

  it("is drawn in the severity of its most serious finding", () => {
    expect(strongest([finding("a", "X", "info"), finding("b", "X", "critical")])).toBe(
      "critical",
    );
    expect(strongest([finding("a", "X", "info"), finding("b", "X", "warning")])).toBe(
      "warning",
    );
    expect(strongest([finding("a", "X", "info")])).toBe("info");
  });
});

describe("filters over the findings", () => {
  const issues = [
    finding("a", "RETRACTED", "critical"),
    finding("b", "MISSING", "critical"),
    finding("c", "UNCITED", "warning"),
    finding("d", "MISSING", "critical"),
    finding("e", "NOTE", "info"),
  ];

  it("offers the level segment only when both levels are present", () => {
    expect(filterChoices(issues).levels).toBe(true);
    expect(
      filterChoices(issues.filter((issue) => issue.severity !== "warning")).levels,
    ).toBe(false);
  });

  it("offers one chip per kind, counted over the whole result, only when there is more than one kind", () => {
    const choices = filterChoices(issues);
    expect(choices.types.map((type) => [type.code, type.count])).toEqual([
      ["RETRACTED", 1],
      ["MISSING", 2],
      ["UNCITED", 1],
      ["NOTE", 1],
    ]);
    expect(choices.all).toBe(5);
    expect(choices.critical).toBe(3);
    expect(choices.warning).toBe(1);
    expect(filterChoices([finding("a", "ONE"), finding("b", "ONE")]).types).toEqual([]);
  });

  it("shows everything when nothing is chosen", () => {
    expect(visibleFindings(issues, NO_FILTER)).toBe(issues);
  });

  it("narrows by level and by kind together, keeping the order", () => {
    expect(
      visibleFindings(issues, { level: "critical", codes: [] }).map(
        (issue) => issue.issueId,
      ),
    ).toEqual(["a", "b", "d"]);
    expect(
      visibleFindings(issues, { level: "all", codes: ["MISSING", "UNCITED"] }).map(
        (issue) => issue.issueId,
      ),
    ).toEqual(["b", "c", "d"]);
    expect(
      visibleFindings(issues, { level: "warning", codes: ["MISSING"] }).map(
        (issue) => issue.issueId,
      ),
    ).toEqual([]);
  });

  it("reads a chosen kind the card no longer holds as no choice at all", () => {
    expect(visibleFindings(issues, { level: "all", codes: ["GONE"] })).toHaveLength(5);
  });

  it("never changes what the counters count", () => {
    const before = filterChoices(issues);
    visibleFindings(issues, { level: "critical", codes: ["MISSING"] });
    expect(filterChoices(issues)).toEqual(before);
  });
});

function checked(
  id: string,
  verdict: string,
  issueIds: readonly string[] = [],
): CheckedReference {
  return {
    referenceId: id,
    position: 1,
    anchor: { kind: "bibkey", bibkey: id },
    verdict,
    sources: [
      { source: "crossref", status: verdict === "verified" ? "found" : "not-found" },
    ],
    issueIds,
  };
}

describe("the result of every checked entry", () => {
  const issues = [finding("iss_1", "RETRACTED", "critical")];
  const references = [
    checked("smith", "retracted", ["iss_1"]),
    checked("rossi", "not-found"),
    checked("kumar", "mismatch"),
    checked("ivanova", "unchecked"),
    ...Array.from({ length: 39 }, (_, index) => checked(`v${String(index)}`, "verified")),
  ];

  it("gives an entry a row of its own unless a finding already stands for it", () => {
    const rows = referenceRows(references, issues);
    expect(rows.map((row) => row.referenceId)).not.toContain("smith");
    // Every entry is visible exactly once: in a row, or in the finding about it.
    expect(rows.length + issues.length).toBe(references.length);
  });

  it("always gives a verified entry its own row", () => {
    const verified = checked("good", "verified", ["iss_1"]);
    expect(referenceRows([verified], issues)).toEqual([verified]);
  });

  it("orders the rows the serious first and folds a verdict shared by two or more", () => {
    const lines = referenceLines(referenceRows(references, issues), () => false);
    expect(
      lines.map((line) =>
        line.kind === "references"
          ? `${line.verdict}×${String(line.references.length)}`
          : `${line.reference.verdict}:${line.reference.referenceId}`,
      ),
    ).toEqual(["mismatch:kumar", "not-found:rossi", "unchecked:ivanova", "verified×39"]);
  });

  it("opens a folded verdict into one row per entry", () => {
    const lines = referenceLines(
      referenceRows(references, issues),
      (verdict) => verdict === "verified",
    );
    expect(lines.filter((line) => line.kind === "reference")).toHaveLength(42);
  });

  it("offers Verified on the level segment and keeps the other entries under All", () => {
    const rows = referenceRows(references, issues);
    const choices = filterChoices(issues, rows);
    expect(choices.verified).toBe(39);
    expect(choices.critical).toBe(1);
    expect(choices.warning).toBe(2);
    expect(choices.all).toBe(rows.length + issues.length);
    expect(choices.levels).toBe(true);
    expect(
      visibleReferences(rows, issues, { ...NO_FILTER, level: "verified" }),
    ).toHaveLength(39);
    expect(
      visibleReferences(rows, issues, { ...NO_FILTER, level: "critical" }),
    ).toHaveLength(0);
    expect(visibleReferences(rows, issues, NO_FILTER)).toHaveLength(rows.length);
  });

  it("hides the entries when a type of finding is chosen, since they have none", () => {
    const rows = referenceRows(references, issues);
    expect(
      visibleReferences(rows, issues, { ...NO_FILTER, codes: ["RETRACTED"] }),
    ).toEqual([]);
  });

  it("counts every verdict, and a verdict this release does not know in none of them", () => {
    const counts = verdictCounts([...references, checked("x", "disputed")]);
    expect(counts).toEqual({
      verified: 39,
      mismatch: 1,
      partial: 0,
      unverifiable: 0,
      retracted: 1,
      "not-found": 1,
      unchecked: 1,
    });
  });
});
