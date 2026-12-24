import { describe, expect, it } from "vitest";

import {
  toEntitlements,
  toJobStatus,
  toCheckSummary,
  toModuleResult,
  toSubmitJobResult,
  toVenueProfiles,
} from "@/lib/api/mappers";
import { fromSubmitJobRequest } from "@/lib/api/mappers/submit";
import {
  zCheckSummary,
  zEntitlements,
  zJobStatus,
  zModuleResult,
  zScoutResponse,
  zSubmitJobResponse,
  zVenueListResponse,
} from "@/lib/api/wire/zod.gen";
import { type SubmitJobRequest, defaultOptions, sourceIds } from "@/lib/domain";

import { scenarios } from "./msw/handlers.gen";

/**
 * The seam. The mappers are fed the contract's own examples, parsed by the
 * schemas generated from that same contract, and what comes out is checked
 * against what the screens need. When the server's shape moves, this is where
 * it stops compiling - one directory, rather than a `undefined` inside JSX.
 */
describe("a module result becomes findings the cards can draw", () => {
  const result = toModuleResult(
    zModuleResult.parse(scenarios.getModuleResult.bibcheck.body),
  );

  it("carries a wording key rather than a ready-made phrase", () => {
    expect(result.issues[0]?.titleKey).toBe("bibcheck.retracted_entry");
    expect(result.issues[0]?.severity).toBe("critical");
  });

  it("the optional collections arrive as empty arrays rather than as undefined", () => {
    // A card that has to branch on undefined before it can map over a list is a
    // card that will forget to, once.
    expect(Array.isArray(result.issues[1]?.evidence)).toBe(true);
    expect(Array.isArray(result.issues[1]?.actions)).toBe(true);
  });

  it("an artifact arrives as text, so the file is assembled here", () => {
    expect(result.artifacts[0]?.content).toContain("@article");
  });
});

describe("a kind this version does not define survives", () => {
  const result = toModuleResult(
    zModuleResult.parse(scenarios.getModuleResult.unknownKinds.body),
  );
  const issue = result.issues[0];

  it("an unfamiliar anchor costs the finding its jump target, not the response", () => {
    expect(issue?.anchors.map((anchor) => anchor.kind)).toEqual(["unknown", "range"]);
    const unfamiliar = issue?.anchors[0];
    expect(unfamiliar?.kind === "unknown" ? unfamiliar.rawKind : "").toBe("sidenote");
  });

  it("the familiar anchor beside it keeps its coordinates", () => {
    const range = issue?.anchors.find((anchor) => anchor.kind === "range");
    expect(range?.kind === "range" ? range.to > range.from : false).toBe(true);
  });

  it("an unfamiliar fact and an unfamiliar action survive too", () => {
    expect(issue?.evidence.map((fact) => fact.kind)).toEqual(["unknown", "text"]);
    expect(issue?.actions.map((action) => action.kind)).toEqual(["unknown", "copy"]);
  });
});

describe("job state becomes what the results screen reads", () => {
  it("a partial job keeps a failed module and a skipped one apart", () => {
    const status = toJobStatus(zJobStatus.parse(scenarios.getJob.partial.body));
    const modules = status.documents[0]?.modules;
    expect(modules?.cite?.state).toBe("error");
    expect(modules?.cite?.errorCode).toBe("LLM_UNAVAILABLE");
    expect(modules?.glossary?.state).toBe("skipped");
    expect(modules?.glossary?.skippedReasonKey).toBe("glossary.skipped.no_acronyms");
  });

  it("a module without a score keeps null rather than becoming zero", () => {
    // "Checked, and it is bad" and "not checked" are different sentences on the
    // card and different actions for the reader.
    const status = toJobStatus(zJobStatus.parse(scenarios.getJob.finished.body));
    expect(status.documents[0]?.modules.cite?.score).toBeNull();
    expect(status.documents[0]?.modules.bibcheck?.score).toBe(64);
  });

  it("whether a module is allowed is not derived from whether access is open", () => {
    const trial = toEntitlements(
      zEntitlements.parse(scenarios.getEntitlements.trial.body),
    );
    expect(trial.access).toBe(false);
    expect(trial.modules.cite.allowed).toBe(true);
  });

  it("a created job carries the token every read of it needs", () => {
    const created = toSubmitJobResult(
      zSubmitJobResponse.parse(scenarios.submitJob.accepted.body),
    );
    expect(created.jobToken).not.toBe("");
  });
});

describe("the list of known venues", () => {
  it("keeps a profile nobody has compared with a venue's rules yet", () => {
    // A profile of a submission system has no date and often no page limit,
    // and one such row must not take the whole list with it.
    const wire = zVenueListResponse.parse({
      venues: [
        { venueId: "hotcrp", name: "HotCRP (generic)" },
        { venueId: "icc", name: "IEEE ICC 2027", pageLimit: 6, checkedAt: "2026-12-20" },
      ],
    });
    expect(toVenueProfiles(wire)).toEqual([
      { venueId: "hotcrp", name: "HotCRP (generic)" },
      { venueId: "icc", name: "IEEE ICC 2027", pageLimit: 6, checkedAt: "2026-12-20" },
    ]);
  });
});

describe("a source the registries grew by", () => {
  it.each(["dblp", "hal", "ietf"])(
    "lets a search answered by %s through the schema",
    (source) => {
      const parsed = zScoutResponse.safeParse({
        results: [],
        searchedSources: ["crossref", source],
        degraded: [source],
      });
      expect(parsed.success).toBe(true);
      expect(sourceIds).toContain(source);
    },
  );
});

describe("what goes out", () => {
  const request: SubmitJobRequest = {
    documents: [
      {
        docId: "0f2c1d64-9b3a-4a7e-8f11-2d9c5b0a7e31",
        // The raw name travels, not the displayed one: sanitisation is a rule
        // about showing a name.
        name: "../paper v7.tex",
        role: "manuscript",
        format: "tex",
        checks: ["presubmit", "cite"],
        text: "\\documentclass{article}",
        textSha256: "a".repeat(64),
        cpLength: 23,
        options: defaultOptions,
        venue: {
          kind: "file",
          source: "neurips-2026.txt",
          docId: "5b1f7a02-3c4e-4d19-9a76-8e2b0c4d5f63",
          state: "ready",
        },
      },
    ],
    locale: "en",
  };

  const wire = fromSubmitJobRequest(request);

  it("the raw file name is what is sent", () => {
    expect(wire.documents[0]?.name).toBe("../paper v7.tex");
  });

  it("the venue names the document carrying the requirements, and no state of ours goes with it", () => {
    // The requirements themselves travel as a document of the job like every
    // other text; the fetch state describes a request the browser made and says
    // nothing about the check.
    expect(wire.documents[0]?.venue).toEqual({
      kind: "file",
      source: "neurips-2026.txt",
      docId: "5b1f7a02-3c4e-4d19-9a76-8e2b0c4d5f63",
    });
  });

  it("the settings of all four modules go with the document, in full", () => {
    // They belong to the document rather than to the job: two manuscripts in
    // one buffer are two manuscripts with two subject areas.
    expect(Object.keys(wire.documents[0]?.options ?? {}).sort()).toEqual([
      "bibcheck",
      "cite",
      "glossary",
      "presubmit",
    ]);
  });

  it("the idempotency key is not a field of the body", () => {
    // It is about delivery rather than about the content of the job, and it
    // travels as a header.
    expect(JSON.stringify(wire)).not.toContain("Idempotency");
    expect(Object.keys(wire).sort()).toEqual(["documents", "locale"]);
  });
});

describe("a BibCheck result carries the result of every entry it checked", () => {
  const result = toModuleResult(
    zModuleResult.parse(scenarios.getModuleResult.bibcheck.body),
  );

  it("names each entry by its anchor, verdict and every source asked", () => {
    const first = result.references?.[0];
    expect(first?.referenceId).toBe("ref_1");
    expect(first?.anchor?.kind).toBe("bibkey");
    expect(first?.verdict).toBe("retracted");
    expect(first?.sources[0]).toEqual({
      source: "crossref",
      status: "found",
      url: "https://doi.org/10.1000/xyz123",
    });
    expect(first?.issueIds).toEqual(["iss_1"]);
  });

  it("carries the receipt's code, the moment of the check and the signed address", () => {
    expect(result.verification?.code).toMatch(/\S/);
    expect(result.verification?.checkedAt).toMatch(/\S/);
    expect(result.verification?.verifyUrl).toMatch(/^https:\/\/.+#s=/);
    expect(result.verification?.total).toBeGreaterThanOrEqual(
      result.verification?.checked ?? 0,
    );
  });

  it("names the entries it could not read, and the abstract beside each citation", () => {
    expect(result.unreadReferences?.[0]?.position).toBeGreaterThan(0);
    const citation = result.citations?.[0];
    expect(citation?.status).toBe("evidence");
    expect(citation?.closest[0]?.sentence).toMatch(/\S/);
  });

  it("keeps an entry with a verdict this release does not know, under its own name", () => {
    const body = structuredClone(scenarios.getModuleResult.bibcheck.body) as unknown as {
      verification: { records: { verdict: string }[] };
    };
    const [row] = body.verification.records;
    if (row !== undefined) row.verdict = "disputed";
    const mapped = toModuleResult(zModuleResult.parse(body));
    expect(mapped.references?.[0]?.verdict).toBe("disputed");
  });
});

describe("a receipt's signed link is confirmed by what the server states", () => {
  it("carries the code, the date and the counts on a genuine token", () => {
    const summary = toCheckSummary(
      zCheckSummary.parse(scenarios.checkReportSummary.genuine.body),
    );
    expect(summary.status).toBe("genuine");
    expect(summary.code).toMatch(/\S/);
    expect(Object.values(summary.counts ?? {}).reduce((a, b) => a + b, 0)).toBe(
      summary.total,
    );
  });

  it("reads an altered token as a status with nothing confirmed", () => {
    const summary = toCheckSummary(
      zCheckSummary.parse(scenarios.checkReportSummary.changed.body),
    );
    expect(summary).toEqual({ status: "changed" });
  });
});

describe("a difference between an entry and its record", () => {
  it("arrives as a typed fact with both values", async () => {
    const { toEvidence } = await import("@/lib/api/mappers");
    expect(
      toEvidence({ kind: "difference", field: "year", yours: "2014", registry: "2015" }),
    ).toEqual({ kind: "difference", field: "year", yours: "2014", registry: "2015" });
  });

  it("names the work the entry's own number leads to", async () => {
    const { toEvidence } = await import("@/lib/api/mappers");
    const fact = {
      kind: "difference",
      field: "doi",
      yours: "10.5555/a",
      registry: "10.5555/b",
      belongsTo: "Another work",
    } as const;
    expect(toEvidence(fact)).toEqual(fact);
  });
});

describe("what a check did not cover", () => {
  it("arrives on the summary a receipt is confirmed with", () => {
    const summary = toCheckSummary(
      zCheckSummary.parse({
        ...scenarios.checkReportSummary.genuine.body,
        notChecked: 2,
      }),
    );
    expect(summary.notChecked).toBe(2);
  });

  it("arrives on an entry, and an empty list of fields is no list", () => {
    const record = (notCompared: string[]) =>
      toModuleResult(
        zModuleResult.parse({
          ...scenarios.getModuleResult.bibcheck.body,
          verification: {
            code: "RS-1",
            checkedAt: "2026-12-23T10:00:00Z",
            total: 1,
            checked: 1,
            records: [
              {
                referenceId: "ref_1",
                position: 1,
                verdict: "partial",
                notCompared,
                sources: [],
              },
            ],
          },
        }),
      ).references?.[0];
    expect(record(["volume"])?.notCompared).toEqual(["volume"]);
    expect(record([])).not.toHaveProperty("notCompared");
  });

  it("arrives on Cite as the sentences read out of all there are", () => {
    const result = toModuleResult(
      zModuleResult.parse({
        ...scenarios.getModuleResult.cite.body,
        claims: { checked: 20, total: 40 },
      }),
    );
    expect(result.claims).toEqual({ checked: 20, total: 40 });
  });
});
