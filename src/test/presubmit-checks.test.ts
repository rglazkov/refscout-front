import { describe, expect, it } from "vitest";

import { fromSubmitJobRequest } from "@/lib/api/mappers/submit";
import { zSubmitJobRequest } from "@/lib/api/wire/zod.gen";
import {
  type CheckOptions,
  type SubmitDocument,
  type VenueRef,
  defaultOptions,
  presubmitChecksOffered,
  presubmitChecksToSend,
  upgradeStoredOptions,
} from "@/lib/domain";

/**
 * PreSubmit is several checks in one, switched on and off per document. What
 * leaves is worked out from the switches and the venue together: checking
 * against the venue's rules needs a venue, and a sub-check only one venue has
 * goes only with that venue's profile.
 */

const neurips: VenueRef = {
  kind: "known",
  source: "NeurIPS 2026",
  venueId: "neurips-2026",
  adds: ["neurips-checklist"],
};

const withChecks = (checks: CheckOptions["presubmit"]["checks"]): CheckOptions => ({
  ...defaultOptions,
  presubmit: { checks },
});

function document(options: CheckOptions, venue?: VenueRef): SubmitDocument {
  return {
    docId: "0f2c1d64-9b3a-4a7e-8f11-2d9c5b0a7e31",
    name: "paper_v7.tex",
    role: "manuscript",
    format: "tex",
    checks: ["presubmit"],
    text: "\\documentclass{article}",
    textSha256: "a".repeat(64),
    cpLength: 23,
    options,
    ...(venue === undefined ? {} : { venue }),
  };
}

const sent = (options: CheckOptions, venue?: VenueRef) =>
  fromSubmitJobRequest({ documents: [document(options, venue)], locale: "en" })
    .documents[0];

describe("the sub-checks a document is offered", () => {
  it("six for every document, and the seventh only with the venue that brings it", () => {
    expect(presubmitChecksOffered(undefined)).toEqual([
      "structure",
      "venue-compliance",
      "bibliography",
      "double-blind",
      "citation-style",
      "publication-quality",
    ]);
    expect(presubmitChecksOffered(neurips)).toContain("neurips-checklist");
  });

  it("every switch is on until the person turns one off", () => {
    expect(presubmitChecksToSend(defaultOptions, neurips)).toHaveLength(7);
  });
});

describe("what goes into the job", () => {
  it("a sub-check switched off is not in the request", () => {
    const wire = sent(
      withChecks(defaultOptions.presubmit.checks.filter((c) => c !== "double-blind")),
      neurips,
    );
    expect(wire?.options.presubmit.checks).not.toContain("double-blind");
    expect(wire?.options.presubmit.checks).toContain("structure");
  });

  it("checking against the venue's rules goes only with a venue", () => {
    expect(sent(defaultOptions)?.options.presubmit.checks).not.toContain(
      "venue-compliance",
    );
    expect(sent(defaultOptions, neurips)?.options.presubmit.checks).toContain(
      "venue-compliance",
    );
  });

  it("requirements of one's own count as a venue as well as a profile does", () => {
    const pasted: VenueRef = {
      kind: "text",
      source: "Pasted requirements",
      docId: "5b1f7a02-3c4e-4d19-9a76-8e2b0c4d5f63",
      state: "ready",
    };
    expect(sent(defaultOptions, pasted)?.options.presubmit.checks).toContain(
      "venue-compliance",
    );
  });

  it("an address whose requirements never arrived is not a venue the server could read", () => {
    const failed: VenueRef = { kind: "url", source: "https://x.test", state: "failed" };
    const wire = sent(defaultOptions, failed);
    expect(wire?.venue).toBeUndefined();
    expect(wire?.options.presubmit.checks).not.toContain("venue-compliance");
  });

  it("the NeurIPS checklist goes only with the profile that brings it", () => {
    const icc: VenueRef = {
      kind: "known",
      source: "IEEE ICC 2027",
      venueId: "ieee-icc-2027",
    };
    expect(sent(defaultOptions, icc)?.options.presubmit.checks).not.toContain(
      "neurips-checklist",
    );
    expect(sent(defaultOptions, neurips)?.options.presubmit.checks).toContain(
      "neurips-checklist",
    );
  });

  it("a profile from the list travels by its id, with no requirements document", () => {
    expect(sent(defaultOptions, neurips)?.venue).toEqual({
      kind: "known",
      venueId: "neurips-2026",
      source: "NeurIPS 2026",
    });
  });

  it("the subject area for Cite goes with the document", () => {
    const options = {
      ...defaultOptions,
      cite: { ...defaultOptions.cite, field: "information theory" },
    };
    expect(sent(options)?.options.cite.field).toBe("information theory");
  });

  it("the request is one the contract accepts", () => {
    const body = fromSubmitJobRequest({
      documents: [document(defaultOptions, neurips)],
      locale: "en",
    });
    expect(zSubmitJobRequest.safeParse(body).success).toBe(true);
  });
});

describe("settings saved by an earlier build", () => {
  it("a double-blind switch that was off becomes every sub-check but that one", () => {
    const upgraded = upgradeStoredOptions({
      ...defaultOptions,
      presubmit: { anonymity: false },
    });
    expect(upgraded.presubmit.checks).not.toContain("double-blind");
    expect(upgraded.presubmit.checks).toContain("structure");
    expect(upgraded.presubmit.checks).toContain("neurips-checklist");
  });

  it("a double-blind switch that was on becomes all of them", () => {
    const upgraded = upgradeStoredOptions({
      ...defaultOptions,
      presubmit: { anonymity: true },
    });
    expect(upgraded.presubmit.checks).toEqual(defaultOptions.presubmit.checks);
  });

  it("the other settings the person made are kept as they were", () => {
    const upgraded = upgradeStoredOptions({
      bibcheck: { ...defaultOptions.bibcheck, keyFormat: "numeric" },
      glossary: { domain: "optics" },
      presubmit: { anonymity: false },
      cite: { source: "document", maxPerClaim: 5, instructions: "recent work" },
    });
    expect(upgraded.bibcheck.keyFormat).toBe("numeric");
    expect(upgraded.glossary.domain).toBe("optics");
    expect(upgraded.cite.maxPerClaim).toBe(5);
    expect(upgraded.cite.instructions).toBe("recent work");
  });

  it("settings already in the present shape come through unchanged", () => {
    const current = withChecks(["structure", "bibliography"]);
    expect(upgradeStoredOptions(current)).toEqual(current);
  });
});
