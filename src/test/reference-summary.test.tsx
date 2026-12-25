// @vitest-environment jsdom
import type * as React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { FindingsList } from "@/features/results/findings-list";
import {
  bySeriousness,
  referenceSummary,
  verdictOfCode,
} from "@/features/results/findings-view";
import { ReferenceSummaryLine } from "@/features/results/reference-summary";
import { type CheckedReference, type Issue, type Severity } from "@/lib/domain";
import { fixedKey, useUiStore } from "@/stores";

import messages from "../messages/en.json";

function show(ui: React.ReactNode) {
  return render(
    <NextIntlClientProvider
      locale="en"
      messages={messages}
      timeZone="UTC"
      onError={(error) => {
        throw error;
      }}
    >
      {ui}
    </NextIntlClientProvider>,
  );
}

const DOC = "doc_1";

function issue(code: string, severity: Severity, key: string): Issue {
  return {
    issueId: `iss_${code}_${key}`,
    serverId: `iss_${code}_${key}`,
    code,
    severity,
    titleKey: `bibcheck.${code.toLowerCase()}`,
    params: { key },
    anchors: [{ kind: "bibkey", bibkey: key }],
    evidence: [],
    actions: [],
  };
}

const checked = (key: string, verdict: string): CheckedReference => ({
  referenceId: `ref_${key}`,
  position: 1,
  key,
  verdict,
  sources: [],
  issueIds: [],
});

/** What a BibCheck body holds while the server keeps the full list to itself. */
const FINDINGS_ONLY: readonly Issue[] = [
  issue("TITLE_CAPITALIZATION", "warning", "_global"),
  issue("REFERENCE_UNCHECKED", "info", "quill2021"),
  issue("REFERENCE_MISMATCH", "warning", "lecun2015"),
  issue("REFERENCE_NOT_FOUND", "warning", "ghost2020"),
  issue("RETRACTED_ENTRY", "critical", "wakefield1998"),
];

afterEach(cleanup);
beforeEach(() => {
  useUiStore.setState({ openCards: {}, openIssues: {}, openGroups: {} });
});

describe("the most serious finding comes first", () => {
  it("whatever order the module wrote them down in", () => {
    expect(bySeriousness(FINDINGS_ONLY).map((entry) => entry.code)).toEqual([
      "RETRACTED_ENTRY",
      "REFERENCE_MISMATCH",
      "REFERENCE_NOT_FOUND",
      "TITLE_CAPITALIZATION",
      "REFERENCE_UNCHECKED",
    ]);
  });

  it("and equal findings keep the order they came in", () => {
    const pair = [
      issue("REFERENCE_MISMATCH", "warning", "b"),
      issue("REFERENCE_MISMATCH", "warning", "a"),
    ];
    expect(bySeriousness(pair).map((entry) => entry.params?.["key"])).toEqual(["b", "a"]);
  });

  it("in the list on the card as well", () => {
    show(
      <FindingsList
        docId={DOC}
        module="bibcheck"
        issues={FINDINGS_ONLY}
        morphing={false}
      />,
    );
    const rows = within(screen.getByTestId("finding-rows")).getAllByRole("listitem");
    expect(rows[0]?.textContent).toContain("A retracted article is cited");
    expect(rows[0]?.textContent).toContain("wakefield1998");
    expect(rows.at(-1)?.textContent).toContain("Not checked");
  });
});

describe("the references in one sentence", () => {
  it("counts every outcome when the server sends the full list", () => {
    const references = [
      checked("a", "verified"),
      checked("b", "verified"),
      checked("c", "mismatch"),
      checked("d", "retracted"),
      checked("e", "not-found"),
      checked("f", "unchecked"),
    ];
    expect(referenceSummary([], references)).toMatchObject({
      complete: true,
      checked: 6,
      attention: 4,
    });
    show(<ReferenceSummaryLine issues={[]} references={references} total={8} />);
    expect(screen.getByTestId("reference-counts").textContent).toBe(
      "6 of 8 references checked: 1 retracted, 1 differs from the record, " +
        "1 with no match found, 1 not checked, 2 match the record",
    );
    expect(screen.queryByTestId("findings-only")).toBeNull();
  });

  it("says what it knows, and no more, when the result holds findings only", () => {
    const summary = referenceSummary(FINDINGS_ONLY, []);
    // No number of checked or matching references: the result does not hold one.
    expect(summary).toMatchObject({ complete: false, attention: 4 });
    expect(summary?.checked).toBeUndefined();
    expect(summary?.counts.verified).toBe(0);

    show(<ReferenceSummaryLine issues={FINDINGS_ONLY} references={[]} />);
    expect(screen.getByTestId("reference-counts").textContent).toBe(
      "4 references need a look: 1 retracted, 1 differs from the record, " +
        "1 with no match found, 1 not checked",
    );
    expect(screen.getByTestId("findings-only").textContent).toBe(
      "Only the references with a finding are listed here.",
    );
  });

  it("is absent for a result that says nothing about any reference", () => {
    expect(
      referenceSummary([issue("TITLE_CAPITALIZATION", "warning", "x")], []),
    ).toBeNull();
  });

  it("never counts a reference that was not checked as one with no match", () => {
    expect(verdictOfCode("REFERENCE_UNCHECKED")).toBe("unchecked");
    expect(verdictOfCode("REFERENCE_NOT_FOUND")).toBe("not-found");
    const summary = referenceSummary([issue("REFERENCE_UNCHECKED", "info", "q")], []);
    expect(summary?.counts["not-found"]).toBe(0);
    expect(summary?.counts.unchecked).toBe(1);
  });
});

describe("what an outcome does not say", () => {
  function open(entry: Issue) {
    useUiStore.getState().toggleIssue(fixedKey(DOC, "bibcheck", entry.issueId));
    show(
      <FindingsList docId={DOC} module="bibcheck" issues={[entry]} morphing={false} />,
    );
    return screen.getByTestId("finding-rows");
  }

  it("no match found is not proof that the paper does not exist", () => {
    const list = open(issue("REFERENCE_NOT_FOUND", "warning", "ghost2020"));
    expect(within(list).getByTestId("verdict-explanation").textContent).toContain(
      "This is not proof that the paper does not exist",
    );
    expect(list.textContent).not.toMatch(/fake/i);
  });

  it("not checked says nothing about the reference, and is not called not found", () => {
    const list = open(issue("REFERENCE_UNCHECKED", "info", "quill2021"));
    expect(within(list).getByTestId("verdict-explanation").textContent).toContain(
      "This says nothing about the reference itself",
    );
    expect(list.textContent).not.toMatch(/not found|no match/i);
  });

  it("a reference row of the full list says the same", () => {
    const row = checked("ghost2020", "not-found");
    useUiStore.getState().toggleIssue(`${DOC}:bibcheck:reference:${row.referenceId}`);
    show(
      <FindingsList
        docId={DOC}
        module="bibcheck"
        issues={[]}
        references={[row]}
        morphing={false}
      />,
    );
    expect(screen.getByTestId("verdict-explanation").textContent).toContain(
      "not proof that the paper does not exist",
    );
  });
});
