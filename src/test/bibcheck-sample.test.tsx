// @vitest-environment jsdom
import type * as React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EvidenceList } from "@/features/results/details/evidence";
import { FindingsList } from "@/features/results/findings-list";
import { isOpenReference } from "@/features/results/findings-view";
import { similarRecordOf } from "@/features/results/references";
import { zModuleResult } from "@/lib/api/schemas";
import { toModuleResult } from "@/lib/api/mappers/issue";
import { type CheckedReference } from "@/lib/domain";
import { track } from "@/lib/telemetry";
import type * as Telemetry from "@/lib/telemetry";
import { cardKey, fixedKey, useUiStore } from "@/stores";

import messages from "../messages/en.json";
import sample from "./corpus/bibcheck-result.json";

/**
 * An answer of the real BibCheck, as the test server sent it. It is held whole:
 * what it shows on screen has to be sentences, and nothing in it may be a
 * surprise to the types that read it.
 */
vi.mock("@/lib/telemetry", async (original) => ({
  ...(await original<typeof Telemetry>()),
  track: vi.fn(),
}));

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

const DOC = sample.docId;
const read = () => toModuleResult(zModuleResult.parse(sample));

const reference = (over: Partial<CheckedReference>): CheckedReference => ({
  referenceId: "ref_1",
  position: 1,
  key: "he2016",
  verdict: "verified",
  sources: [],
  issueIds: [],
  ...over,
});

function list(references: readonly CheckedReference[]) {
  for (const row of references) {
    useUiStore.getState().toggleIssue(`${DOC}:bibcheck:reference:${row.referenceId}`);
  }
  return show(
    <FindingsList
      docId={DOC}
      module="bibcheck"
      issues={[]}
      references={references}
      morphing={false}
    />,
  );
}

afterEach(cleanup);
beforeEach(() => {
  vi.mocked(track).mockClear();
  useUiStore.setState({ openCards: {}, openIssues: {}, openGroups: {} });
});

describe("an answer of the real BibCheck", () => {
  it("is read without a complaint", () => {
    const result = read();
    expect(result.references).toHaveLength(4);
    expect(result.issues).toHaveLength(3);
    expect(track).not.toHaveBeenCalled();
  });

  it("is shown in words, with no key of the dictionary and no code", () => {
    const result = read();
    // Every group opened, so every row is drawn, and every row opened, so what
    // its panel says is there to be read.
    for (const group of ["reference:verified", "reference:not-found"]) {
      useUiStore.getState().openGroup(cardKey(DOC, "bibcheck"), group);
    }
    for (const issue of result.issues) {
      useUiStore.getState().toggleIssue(fixedKey(DOC, "bibcheck", issue.issueId));
    }
    for (const row of result.references ?? []) {
      useUiStore.getState().toggleIssue(`${DOC}:bibcheck:reference:${row.referenceId}`);
    }
    const { container } = show(
      <FindingsList
        docId={DOC}
        module="bibcheck"
        issues={result.issues}
        references={result.references ?? []}
        {...(result.citations === undefined ? {} : { citations: result.citations })}
        morphing={false}
      />,
    );
    const text = container.textContent;
    expect(text).toContain("This reference has a DOI you can add");
    expect(text).toContain("10.1109/cvpr.2016.90");
    expect(text).not.toMatch(/bibcheck\.|evidence\.|REFERENCE_|MISSING_MESSAGE/);
    expect(track).not.toHaveBeenCalled();
  });
});

describe("the notes on a preprint's year", () => {
  const years = { citedYear: 2016, preprintYear: 2015, venue: "CVPR" };
  const cases = [
    [
      "bibcheck.note.preprint_year",
      years,
      "The preprint appeared in 2015. If you cite the 2016 version in CVPR, the year is right.",
    ],
    [
      "bibcheck.note.preprint_year_cites_preprint",
      { preprintYear: 2015 },
      "If you cite the preprint, use the year 2015.",
    ],
    [
      "bibcheck.note.preprint_year_no_venue",
      { citedYear: 2016, preprintYear: 2015 },
      "If you cite the 2016 version, add where it was published.",
    ],
  ] as const;

  it.each(cases)("%s has a short name and a sentence under it", (key, params, text) => {
    list([reference({ verdict: "mismatch", note: { key, params } })]);
    const row = screen.getByTestId("reference-row");
    expect(within(row).getByText("Preprint year")).toBeTruthy();
    expect(within(row).getByTestId("reference-note").textContent).toBe(text);
  });

  it("of a kind this release does not know leaves the verdict and no key", () => {
    list([reference({ verdict: "mismatch", note: { key: "bibcheck.note.tomorrow" } })]);
    const row = screen.getByTestId("reference-row");
    expect(within(row).getByText("Found, but details differ")).toBeTruthy();
    expect(within(row).queryByTestId("reference-note")).toBeNull();
  });
});

describe("what a difference names", () => {
  it("says which work the entry's own number belongs to, and counts authors", () => {
    show(
      <EvidenceList
        facts={[
          {
            kind: "difference",
            field: "doi",
            yours: "10.5555/wrong",
            registry: "10.5555/right",
            belongsTo: "Another work",
          },
          { kind: "difference", field: "missing_authors", yours: "3", registry: "5" },
        ]}
      />,
    );
    const rows = within(screen.getByTestId("differences")).getAllByRole("row");
    expect(within(rows[1] as HTMLElement).getByTestId("belongs-to").textContent).toBe(
      "Belongs to: Another work",
    );
    expect((rows[2] as HTMLElement).textContent).toBe("Number of authors35");
  });
});

describe("an entry that could not be fully confirmed", () => {
  const url = "https://doi.org/10.5555/close";
  const found = [{ source: "crossref", status: "found", url }];

  it("leads to the similar record when that is all there is", () => {
    const row = reference({ verdict: "partial", sources: found });
    expect(similarRecordOf(row)).toEqual({ source: "crossref", url });
    expect(isOpenReference(row)).toBe(false);
    list([row]);
    expect(screen.getByTestId("reference-similar").getAttribute("href")).toBe(url);
    expect(screen.queryByTestId("reference-record")).toBeNull();
  });

  it("leads to its own record when some fields went uncompared", () => {
    const row = reference({ verdict: "partial", sources: found, notCompared: ["pages"] });
    expect(similarRecordOf(row)).toBeNull();
    expect(isOpenReference(row)).toBe(true);
    list([row]);
    expect(screen.getByTestId("reference-record").getAttribute("href")).toBe(url);
    expect(screen.getByTestId("check-again-reason").textContent).toBe(
      "Not compared: pages.",
    );
  });

  it("never links an address that is not a web page", () => {
    expect(
      similarRecordOf(
        reference({
          verdict: "partial",
          sources: [{ source: "crossref", status: "found", url: "javascript:alert(1)" }],
        }),
      ),
    ).toBeNull();
  });
});
