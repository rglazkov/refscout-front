// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import type * as React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { usePlainDetail } from "@/features/results/source-name";
import { toIssue } from "@/lib/api/mappers/issue";

import messages from "../messages/en.json";

/**
 * Words a person meets on the way to a result, and none of the product's own:
 * no "buffer", no key the module invented, no identifier out of its code, and
 * a count that agrees with its noun.
 */
afterEach(cleanup);

const t = createTranslator({ locale: "en", messages });

function wrapper({ children }: { readonly children: React.ReactNode }) {
  return (
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      {children}
    </NextIntlClientProvider>
  );
}

describe("the counts above the files", () => {
  it("say 1 document and 2 documents", () => {
    expect(t("buffer.inBuffer", { documents: 1, chars: "40" })).toBe(
      "Your files: 1 document · 40 characters",
    );
    expect(t("buffer.willSend", { documents: 1, chars: "40" })).toBe(
      "Will be sent: 1 document · 40 characters",
    );
    expect(t("buffer.willSend", { documents: 2, chars: "40" })).toBe(
      "Will be sent: 2 documents · 40 characters",
    );
    expect(t("buffer.spineCount", { documents: 1 })).toBe("1 document");
  });
});

describe("the dictionary", () => {
  const sentences: string[] = [];
  const walk = (node: unknown): void => {
    if (typeof node === "string") sentences.push(node);
    else if (node !== null && typeof node === "object") Object.values(node).forEach(walk);
  };
  walk(messages);

  it("never says buffer", () => {
    expect(sentences.filter((sentence) => /\bbuffer\b/i.test(sentence))).toEqual([]);
  });

  it("never calls a reference fake", () => {
    expect(sentences.filter((sentence) => /\bfake/i.test(sentence))).toEqual([]);
  });

  it("names the company in no sentence of the interface", () => {
    // It stands in the Terms, the Imprint and the checkout, which read it from
    // the site's own record and not from here.
    expect(
      sentences.filter((sentence) => /\{entity\}|Insectivora/.test(sentence)),
    ).toEqual([]);
  });

  it("promises on the home page the line a real result gives", () => {
    expect(
      t("workspace.example.counts", {
        checked: 42,
        verified: 39,
        retracted: 1,
        notFound: 2,
      }),
    ).toBe(
      "42 references checked: 1 retracted, 2 with no match found, 39 match the record",
    );
  });
});

describe("a sentence the server wrote", () => {
  it("has its identifiers put into words", () => {
    const { result } = renderHook(() => usePlainDetail(), { wrapper });
    expect(
      result.current(
        "Mixed title capitalisation styles detected: sentence_case, title_case",
      ),
    ).toBe("Mixed title capitalisation styles detected: sentence case, title case");
    expect(result.current("Could not reach: openalex, semantic_scholar.")).toBe(
      "Could not reach: OpenAlex, Semantic Scholar.",
    );
  });

  it("leaves a key of the person's own bibliography alone", () => {
    const { result } = renderHook(() => usePlainDetail(), { wrapper });
    expect(result.current("Entry smith_2020 repeats doe_et_al.")).toBe(
      "Entry smith_2020 repeats doe_et_al.",
    );
    expect(result.current("Entries hal2020 and core-methods are the same.")).toBe(
      "Entries hal2020 and core-methods are the same.",
    );
  });

  it("leaves an address and a DOI alone", () => {
    const { result } = renderHook(() => usePlainDetail(), { wrapper });
    for (const detail of [
      "See https://arxiv.org/abs/1706.03762.",
      "Found at core.ac.uk/download/1.pdf",
      "The DOI is 10.48550/arxiv.1706.03762",
    ]) {
      expect(result.current(detail)).toBe(detail);
    }
  });

  it("takes core for a database only in a list of them", () => {
    const { result } = renderHook(() => usePlainDetail(), { wrapper });
    for (const detail of ["The core claim has no source.", "At its core, it is new."]) {
      expect(result.current(detail)).toBe(detail);
    }
    expect(result.current("Could not reach: crossref, core.")).toBe(
      "Could not reach: Crossref, CORE.",
    );
    expect(result.current("Could not reach: core, crossref.")).toBe(
      "Could not reach: CORE, Crossref.",
    );
  });
});

describe("a finding about the bibliography as a whole", () => {
  it("arrives without the module's placeholder key", () => {
    const issue = toIssue({
      issueId: "iss_1",
      code: "TITLE_CAPITALIZATION",
      severity: "warning",
      titleKey: "bibcheck.title_capitalization",
      params: { key: "_global" },
      anchors: [{ kind: "bibkey", bibkey: "_global" }],
    });
    expect(issue.anchors).toEqual([]);
  });

  it("and a real key is kept", () => {
    const issue = toIssue({
      issueId: "iss_2",
      code: "REFERENCE_MISMATCH",
      severity: "warning",
      titleKey: "bibcheck.reference_mismatch",
      anchors: [{ kind: "bibkey", bibkey: "he2016" }],
    });
    expect(issue.anchors).toEqual([{ kind: "bibkey", bibkey: "he2016" }]);
  });
});
