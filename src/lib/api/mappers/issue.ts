import { countCodePoints } from "@/lib/docs";
import {
  asCpOffset,
  type Anchor,
  type Artifact,
  type BiblioRecord,
  type CheckedReference,
  type CheckSummary,
  type CitationEvidence,
  type CiteBlock,
  type CiteCandidate,
  type Evidence,
  type Issue,
  type IssueAction,
  type ModuleResult,
  type SourceCheck,
  isKnownCitationStatus,
  isKnownStatus,
  isKnownVerdict,
} from "@/lib/domain";
import {
  type Anchor as WireAnchor,
  type Artifact as WireArtifact,
  type BiblioRecord as WireBiblioRecord,
  type CheckSummary as WireCheckSummary,
  type CitationEvidence as WireCitationEvidence,
  type SourceCheck as WireSourceCheck,
  type Verification as WireVerification,
  type VerificationRecord as WireVerificationRecord,
  type CiteBlock as WireCiteBlock,
  type CiteCandidate as WireCiteCandidate,
  type Evidence as WireEvidence,
  type Issue as WireIssue,
  type IssueAction as WireIssueAction,
} from "@/lib/api/wire";
import { type IncomingModuleResult } from "@/lib/api/schemas";
import { track } from "@/lib/telemetry";
// Before the schemas themselves: the flag it sets is read as they are built.
import "@/lib/api/schemas/jitless";
import {
  zActionCopy,
  zActionDownload,
  zActionOpenSource,
  zActionReplace,
  zAnchorBibkey,
  zAnchorPoint,
  zAnchorQuote,
  zAnchorRange,
  zEvidenceDate,
  zEvidenceDoi,
  zEvidenceNumber,
  zEvidenceDifference,
  zEvidenceSource,
  zEvidenceText,
  zEvidenceUrl,
} from "@/lib/api/wire/zod.gen";

/**
 * The seam. The signature is the whole point: the day the server's shape moves,
 * it stops compiling here, in one directory, rather than showing up as
 * `undefined` inside JSX.
 *
 * The branches are parsed rather than narrowed by their tag. The open branch of
 * each union accepts any `kind` at all, so a check on the tag alone tells
 * TypeScript nothing - and an unfamiliar kind has to survive, costing the
 * finding its jump target rather than costing the whole response.
 */
export function toIssue(w: WireIssue, issueId: string = w.issueId): Issue {
  return {
    issueId,
    serverId: w.issueId,
    code: w.code,
    severity: w.severity,
    titleKey: w.titleKey,
    ...(w.params === undefined ? {} : { params: w.params }),
    ...(w.detail === undefined ? {} : { detail: w.detail }),
    anchors: w.anchors.filter((anchor) => !isPlaceholderKey(anchor)).map(toAnchor),
    evidence: (w.evidence ?? []).map(toEvidence),
    actions: (w.actions ?? []).map(toAction),
    ...(w.cite === undefined ? {} : { cite: toCiteBlock(w.cite) }),
  };
}

/**
 * A finding about the bibliography as a whole arrives pinned to a key that no
 * entry has ("_global"). It is the module's own bookkeeping: shown, it is a
 * code beside the finding and, having no place in any text, a "place not
 * found" beside that. Such a finding has no place, and says so by having none.
 */
function isPlaceholderKey(w: WireAnchor): boolean {
  if (w.kind !== "bibkey") return false;
  const key = (w as { readonly bibkey?: unknown }).bibkey;
  return typeof key === "string" && key.startsWith("_");
}

export function toAnchor(w: WireAnchor): Anchor {
  switch (w.kind) {
    case "range": {
      const a = zAnchorRange.parse(w);
      /*
       * The quote is the safety net under the coordinates, and it is only a net
       * if it is the whole of what the range covers: the contract has it equal
       * to the text between the two offsets, character for character, and its
       * length in code points equal to the distance between them. A quote that
       * is shorter was truncated or was measured in another unit, and either
       * way the offsets beside it describe a different text.
       *
       * It is checked here rather than where the highlight is drawn, because
       * this is where the answer first exists - and it costs the place, never
       * the finding: the row stays in the list without a page beside it.
       */
      const expected = a.to - a.from;
      const actual = countCodePoints(a.quote);
      if (actual !== expected) {
        // Lengths, never the quote: a telemetry event carries numbers, and the
        // quote is a sentence of somebody's manuscript.
        track("schema_error", {
          code: "QUOTE_LENGTH_MISMATCH:anchor.quote",
          context: { expected, actual },
        });
      }
      return {
        kind: "range",
        ...(a.docId === undefined ? {} : { docId: a.docId }),
        from: asCpOffset(a.from),
        to: asCpOffset(a.to),
        quote: a.quote,
        ...(a.prefix === undefined ? {} : { prefix: a.prefix }),
        ...(a.suffix === undefined ? {} : { suffix: a.suffix }),
        ...(actual === expected ? {} : { quoteMismatch: true as const }),
      };
    }
    case "quote": {
      const a = zAnchorQuote.parse(w);
      return {
        kind: "quote",
        ...(a.docId === undefined ? {} : { docId: a.docId }),
        quote: a.quote,
        ...(a.prefix === undefined ? {} : { prefix: a.prefix }),
        ...(a.suffix === undefined ? {} : { suffix: a.suffix }),
        ...(a.near === undefined ? {} : { near: asCpOffset(a.near) }),
      };
    }
    case "point": {
      const a = zAnchorPoint.parse(w);
      return {
        kind: "point",
        ...(a.docId === undefined ? {} : { docId: a.docId }),
        at: asCpOffset(a.at),
        ...(a.prefix === undefined ? {} : { prefix: a.prefix }),
        ...(a.suffix === undefined ? {} : { suffix: a.suffix }),
      };
    }
    case "bibkey": {
      const a = zAnchorBibkey.parse(w);
      return {
        kind: "bibkey",
        ...(a.docId === undefined ? {} : { docId: a.docId }),
        bibkey: a.bibkey,
      };
    }
    case "document":
      return {
        kind: "document",
        ...(w.docId === undefined ? {} : { docId: w.docId }),
      };
    default:
      return {
        kind: "unknown",
        rawKind: w.kind,
        ...(w.docId === undefined ? {} : { docId: w.docId }),
      };
  }
}

export function toEvidence(w: WireEvidence): Evidence {
  switch (w.kind) {
    case "doi":
      return { kind: "doi", value: zEvidenceDoi.parse(w).value };
    case "url":
      return { kind: "url", value: zEvidenceUrl.parse(w).value };
    case "date": {
      const e = zEvidenceDate.parse(w);
      return { kind: "date", labelKey: e.labelKey, value: e.value };
    }
    case "number": {
      const e = zEvidenceNumber.parse(w);
      return { kind: "number", labelKey: e.labelKey, value: e.value };
    }
    case "text": {
      const e = zEvidenceText.parse(w);
      return { kind: "text", labelKey: e.labelKey, value: e.value };
    }
    case "source": {
      const e = zEvidenceSource.parse(w);
      return {
        kind: "source",
        labelKey: e.labelKey,
        title: e.title,
        ...(e.url === undefined ? {} : { url: e.url }),
      };
    }
    case "difference": {
      const e = zEvidenceDifference.parse(w);
      return {
        kind: "difference",
        field: e.field,
        yours: e.yours,
        registry: e.registry,
        ...(e.belongsTo === undefined ? {} : { belongsTo: e.belongsTo }),
      };
    }
    default:
      return { kind: "unknown", rawKind: w.kind };
  }
}

export function toAction(w: WireIssueAction): IssueAction {
  switch (w.kind) {
    case "copy": {
      const a = zActionCopy.parse(w);
      return {
        kind: "copy",
        value: a.value,
        ...(a.labelKey === undefined ? {} : { labelKey: a.labelKey }),
      };
    }
    case "replace": {
      const a = zActionReplace.parse(w);
      return {
        kind: "replace",
        value: a.value,
        anchorIndex: a.anchorIndex ?? 0,
        ...(a.labelKey === undefined ? {} : { labelKey: a.labelKey }),
      };
    }
    case "openSource": {
      const a = zActionOpenSource.parse(w);
      return {
        kind: "openSource",
        url: a.url,
        ...(a.labelKey === undefined ? {} : { labelKey: a.labelKey }),
      };
    }
    case "download": {
      const a = zActionDownload.parse(w);
      return {
        kind: "download",
        artifact: a.artifact,
        ...(a.labelKey === undefined ? {} : { labelKey: a.labelKey }),
      };
    }
    default:
      return { kind: "unknown", rawKind: w.kind };
  }
}

export function toArtifact(w: WireArtifact): Artifact {
  return { kind: w.kind, labelKey: w.labelKey, content: w.content };
}

export function toModuleResult(
  w: IncomingModuleResult,
  requestId?: string,
): ModuleResult {
  return {
    module: w.module,
    docId: w.docId,
    attempt: w.attempt,
    offsetUnit: w.offsetUnit,
    ...(requestId === undefined || requestId === "" ? {} : { requestId }),
    issues: withEffectiveIds(w.issues, w.module),
    artifacts: (w.artifacts ?? []).map(toArtifact),
    ...(w.verification === undefined ? {} : toVerification(w.verification, w.module)),
    ...(w.unreadReferences === undefined
      ? {}
      : {
          unreadReferences: w.unreadReferences.map((row) => ({
            position: row.position,
            ...(row.anchor === undefined ? {} : { anchor: toAnchor(row.anchor) }),
          })),
        }),
    ...(w.citations === undefined
      ? {}
      : { citations: w.citations.map((row) => toCitationEvidence(row, w.module)) }),
    ...(w.claims === undefined
      ? {}
      : { claims: { checked: w.claims.checked, total: w.claims.total } }),
    texts: w.texts.map((text) => ({
      docId: text.docId,
      textSha256: text.textSha256,
      cpLength: text.cpLength,
    })),
  };
}

/**
 * The record of a BibCheck run: its rows, and the stamp the verification report
 * takes from the server. The rows and the stamp are held apart because the rows
 * are what the card lists and the stamp is what the report prints.
 */
function toVerification(
  w: WireVerification,
  module: string,
): Pick<ModuleResult, "references" | "verification"> {
  return {
    references: w.records.map((row) => toCheckedReference(row, module)),
    verification: {
      code: w.code,
      checkedAt: w.checkedAt,
      total: w.total,
      checked: w.checked,
      ...(w.verifyUrl === undefined ? {} : { verifyUrl: w.verifyUrl }),
    },
  };
}

/**
 * One entry as BibCheck checked it. A verdict or a source status this release
 * does not define is kept as it came - the entry still counts - and it is
 * reported, because a new value is a change on the server that the screen only
 * half understands. The value is the server's own enumeration, never text out
 * of the document.
 */
export function toCheckedReference(
  w: WireVerificationRecord,
  module: string,
): CheckedReference {
  if (!isKnownVerdict(w.verdict)) {
    track("schema_error", {
      code: `SCHEMA_MISMATCH:${module}.verification.records.verdict=${w.verdict}`,
    });
  }
  return {
    referenceId: w.referenceId,
    position: w.position,
    ...(w.anchor === undefined ? {} : { anchor: toAnchor(w.anchor) }),
    ...(w.key === undefined ? {} : { key: w.key }),
    ...(w.title === undefined ? {} : { title: w.title }),
    verdict: w.verdict,
    ...(w.note === undefined
      ? {}
      : {
          note: {
            key: w.note.key,
            ...(w.note.params === undefined ? {} : { params: w.note.params }),
          },
        }),
    ...(w.doi === undefined ? {} : { doi: w.doi }),
    ...(w.notCompared === undefined || w.notCompared.length === 0
      ? {}
      : { notCompared: w.notCompared }),
    sources: w.sources.map((source) => toSourceCheck(source, module)),
    ...(w.openAccessUrl === undefined ? {} : { openCopyUrl: w.openAccessUrl }),
    issueIds: w.issueIds ?? [],
  };
}

function toCitationEvidence(w: WireCitationEvidence, module: string): CitationEvidence {
  if (!isKnownCitationStatus(w.status)) {
    track("schema_error", {
      code: `SCHEMA_MISMATCH:${module}.citations.status=${w.status}`,
    });
  }
  return {
    key: w.key,
    anchor: toAnchor(w.anchor),
    status: w.status,
    closest: (w.closest ?? []).map((row) => ({
      sentence: row.sentence,
      position: row.position,
    })),
    ...(w.sourceUrl === undefined ? {} : { sourceUrl: w.sourceUrl }),
  };
}

/** What a report's signed link states, as the confirmation page reads it. */
export function toCheckSummary(w: WireCheckSummary): CheckSummary {
  return {
    status: w.status,
    ...(w.code === undefined ? {} : { code: w.code }),
    ...(w.checkedAt === undefined ? {} : { checkedAt: w.checkedAt }),
    ...(w.total === undefined ? {} : { total: w.total }),
    ...(w.counts === undefined ? {} : { counts: w.counts }),
    ...(w.notChecked === undefined ? {} : { notChecked: w.notChecked }),
  };
}

function toSourceCheck(w: WireSourceCheck, module: string): SourceCheck {
  if (!isKnownStatus(w.status)) {
    track("schema_error", {
      code: `SCHEMA_MISMATCH:${module}.verification.records.sources.status=${w.status}`,
    });
  }
  return {
    source: w.source,
    status: w.status,
    ...(w.url === undefined ? {} : { url: w.url }),
  };
}

/**
 * The identifiers the rest of the product uses, assigned here, once, at the
 * boundary. The module's own `issueId` wins and is normally the whole story:
 * the contract has it unique within a document and a module, and stable across
 * polls and across a retry, which is what keeps a person's marks on the finding
 * they marked.
 *
 * When the same one arrives twice inside one body, both findings are kept and
 * the second is given a suffix. Folding them together would lose a finding, and
 * a lost finding is a check the person paid for and did not receive; letting
 * them share an identifier would put one person's mark on two rows. The
 * duplication is reported, because it is the module's defect and it is
 * invisible from the outside.
 */
function withEffectiveIds(
  issues: IncomingModuleResult["issues"],
  module: string,
): readonly Issue[] {
  const seen = new Map<string, number>();
  return issues.map((issue) => {
    const repeats = seen.get(issue.issueId) ?? 0;
    seen.set(issue.issueId, repeats + 1);
    if (repeats === 0) return toIssue(issue);

    track("schema_error", {
      code: `DUPLICATE_ISSUE_ID:${module}`,
      context: { repeat: repeats },
    });
    return toIssue(issue, `${issue.issueId}#${repeats}`);
  });
}

/**
 * A work as the databases returned it. Exported because a search returns the
 * same record as a Cite candidate does, and mapping it twice is how two screens
 * end up disagreeing about what a record is.
 */
export function toBiblioRecord(w: WireBiblioRecord): BiblioRecord {
  return {
    title: w.title,
    authors: w.authors,
    ...(w.year === undefined ? {} : { year: w.year }),
    ...(w.venue === undefined ? {} : { venue: w.venue }),
    ...(w.citedBy === undefined ? {} : { citedBy: w.citedBy }),
    ...(w.doi === undefined ? {} : { doi: w.doi }),
    ...(w.doiVerified === undefined ? {} : { doiVerified: w.doiVerified }),
    ...(w.url === undefined ? {} : { url: w.url }),
    openAccess: w.openAccess,
    sources: w.sources,
    ...(w.abstract === undefined ? {} : { abstract: w.abstract }),
  };
}

function toCiteCandidate(w: WireCiteCandidate): CiteCandidate {
  return {
    ...toBiblioRecord(w),
    candidateId: w.candidateId,
    relevance: w.relevance,
    alreadyCited: w.alreadyCited,
    lowRelevance: w.lowRelevance,
  };
}

function toCiteBlock(w: WireCiteBlock): CiteBlock {
  return {
    query: w.query,
    candidates: w.candidates.map(toCiteCandidate),
    ...(w.provenance?.ai_generated === true
      ? { aiWritten: { model: w.provenance.model, provider: w.provenance.provider } }
      : {}),
  };
}
