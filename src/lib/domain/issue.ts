import { type ModuleId, type Severity } from "./ids";
import { type CpOffset } from "./offsets";

/**
 * One finding, in the shape the card that draws it needs. The domain is
 * designed from the screens, so what is here is what a card draws: a severity,
 * a phrase key with its substitutions, the places it points at, typed facts,
 * offered actions, and whether an edit has left it behind.
 */
export type Issue = {
  /**
   * The identifier everything else hangs on: the marks a person puts on a
   * finding, the open row on the screen, the line in the report. It is the
   * server's `issueId` unless that arrived twice inside one body, in which case
   * the second finding is given a suffix rather than being folded into the
   * first - two findings that share an identifier are still two findings, and
   * one of them silently disappearing is a check the person paid for and did
   * not get.
   */
  readonly issueId: string;
  /** As the module sent it, before any suffix. */
  readonly serverId: string;
  readonly code: string;
  readonly severity: Severity;
  /** A key into the dictionary, never a ready-made phrase. */
  readonly titleKey: string;
  readonly params?: Params;
  /** Plain text from the module; it reaches the DOM as a text node. */
  readonly detail?: string;
  readonly anchors: readonly Anchor[];
  readonly evidence: readonly Evidence[];
  readonly actions: readonly IssueAction[];
  readonly cite?: CiteBlock;
};

export type Params = Readonly<Record<string, string | number>>;

/**
 * A place in a document as a module addressed it - what arrived, not where it
 * ended up. Every offset here is counted in code points, which is the unit of
 * the wire and not the unit the browser works in, and the type says so: the
 * resolver turns one of these into a place on the live text, and nothing else
 * in the product is allowed to treat these numbers as positions in a string.
 *
 * The unfamiliar branch is not a defect of the mapper: a `kind` this version
 * does not define arrives, parses, and costs the finding its jump target rather
 * than costing the response.
 */
export type Anchor =
  | {
      readonly kind: "range";
      readonly docId?: string;
      readonly from: CpOffset;
      readonly to: CpOffset;
      readonly quote: string;
      readonly prefix?: string;
      readonly suffix?: string;
      /**
       * The quote is not as long as the range it describes, so one of the two
       * was counted in another unit or the quote was cut short. The place is
       * unusable and the finding keeps it rather than losing the finding; what
       * it costs is the page number beside it and, later, the highlight.
       */
      readonly quoteMismatch?: true;
    }
  | {
      readonly kind: "quote";
      readonly docId?: string;
      readonly quote: string;
      readonly prefix?: string;
      readonly suffix?: string;
      readonly near?: CpOffset;
    }
  | {
      readonly kind: "point";
      readonly docId?: string;
      readonly at: CpOffset;
      readonly prefix?: string;
      readonly suffix?: string;
    }
  | { readonly kind: "bibkey"; readonly docId?: string; readonly bibkey: string }
  | { readonly kind: "document"; readonly docId?: string }
  | { readonly kind: "unknown"; readonly docId?: string; readonly rawKind: string };

export type Evidence =
  | { readonly kind: "doi"; readonly value: string }
  | { readonly kind: "url"; readonly value: string }
  | { readonly kind: "date"; readonly labelKey: string; readonly value: string }
  | { readonly kind: "number"; readonly labelKey: string; readonly value: number }
  | { readonly kind: "text"; readonly labelKey: string; readonly value: string }
  | {
      readonly kind: "source";
      readonly labelKey: string;
      readonly title: string;
      readonly url?: string;
    }
  /**
   * One field where an entry and the registry's record disagree. An empty
   * string is a value unknown on that side; `field` is an open set, and a field
   * the dictionary has no word for is named by itself.
   */
  | {
      readonly kind: "difference";
      readonly field: string;
      readonly yours: string;
      readonly registry: string;
      /** The title of the work the entry's own identifier leads to. */
      readonly belongsTo?: string;
    }
  | { readonly kind: "unknown"; readonly rawKind: string };

export type IssueAction =
  | { readonly kind: "copy"; readonly labelKey?: string; readonly value: string }
  | {
      readonly kind: "replace";
      readonly labelKey?: string;
      readonly value: string;
      readonly anchorIndex: number;
    }
  | { readonly kind: "openSource"; readonly labelKey?: string; readonly url: string }
  | { readonly kind: "download"; readonly labelKey?: string; readonly artifact: number }
  | { readonly kind: "unknown"; readonly rawKind: string };

/** A work as the databases returned it. Every field is third-party text. */
export type BiblioRecord = {
  readonly title: string;
  readonly authors: readonly string[];
  readonly year?: number;
  readonly venue?: string;
  readonly citedBy?: number;
  readonly doi?: string;
  /** The search resolved this DOI while the answer was being assembled. */
  readonly doiVerified?: boolean;
  readonly url?: string;
  readonly openAccess: boolean;
  readonly sources: readonly string[];
  readonly abstract?: string;
};

export type CiteCandidate = BiblioRecord & {
  readonly candidateId: string;
  readonly relevance: number;
  readonly alreadyCited: boolean;
  readonly lowRelevance: boolean;
};

export type CiteBlock = {
  readonly query: string;
  readonly candidates: readonly CiteCandidate[];
  /** Set when a language model chose the claim or wrote the query (EU AI Act Art. 50). */
  readonly aiWritten?: { readonly model: string; readonly provider: string };
};

/**
 * Generated text the client turns into a file; the server hands out no
 * files.
 */
export type Artifact = {
  readonly kind: "bib" | "tex" | "md" | "txt";
  readonly labelKey: string;
  readonly content: string;
};

/**
 * What the sources established about one bibliography entry. A verdict this
 * release does not define arrives as it was sent and is shown without a mark:
 * the entry still counts among the entries checked.
 */
export const referenceVerdicts = [
  "verified",
  "mismatch",
  "partial",
  "retracted",
  "not-found",
  "unchecked",
  "unverifiable",
] as const;
export type ReferenceVerdict = (typeof referenceVerdicts)[number];

export function isKnownVerdict(verdict: string): verdict is ReferenceVerdict {
  return (referenceVerdicts as readonly string[]).includes(verdict);
}

/** What one source answered about one entry; `failed` is a source that did not answer. */
export const sourceStatuses = ["found", "not-found", "failed"] as const;
export type SourceStatus = (typeof sourceStatuses)[number];

export function isKnownStatus(status: string): status is SourceStatus {
  return (sourceStatuses as readonly string[]).includes(status);
}

export type SourceCheck = {
  /** A database the client names from its dictionary. */
  readonly source: string;
  /** As the module sent it; a status this release does not define is listed by name alone. */
  readonly status: string;
  /** The work's record in this source, when it was found there. */
  readonly url?: string;
};

/**
 * One entry of a bibliography as BibCheck checked it: one per entry the sources
 * were asked about, whatever came of it, so the rows are the record of the check
 * itself and not only of its problems.
 */
export type CheckedReference = {
  readonly referenceId: string;
  /** The entry's place in the bibliography, from 1. */
  readonly position: number;
  /**
   * Where the entry is; its text is taken from the person's own copy through
   * this. Absent when the module could not place the entry.
   */
  readonly anchor?: Anchor;
  /** The citation key and the title as the module read them, for an entry with no place. */
  readonly key?: string;
  readonly title?: string;
  /** As the module sent it; a verdict this release does not define is shown without a mark. */
  readonly verdict: string;
  /** A difference that is expected - the row reads as a note rather than as a problem. */
  readonly note?: { readonly key: string; readonly params?: Params };
  readonly doi?: string;
  /**
   * The fields that were left uncompared because a source did not answer. The
   * verdict stands on what was compared, and these are what checking the entry
   * again is for.
   */
  readonly notCompared?: readonly string[];
  /** Every source asked, in the order asked, whatever each answered. */
  readonly sources: readonly SourceCheck[];
  readonly openCopyUrl?: string;
  /** The effective ids of the findings in the same body that are about this entry. */
  readonly issueIds: readonly string[];
};

/**
 * What the verification report takes from the server: the code and the moment
 * of the check, how many entries the bibliography has and how many were
 * checked, and the signed address its QR code carries.
 */
export type VerificationStamp = {
  readonly code: string;
  readonly checkedAt: string;
  readonly total: number;
  readonly checked: number;
  readonly verifyUrl?: string;
};

/** An entry the module could not read from the text, so the check did not cover it. */
export type UnreadReference = {
  readonly position: number;
  readonly anchor?: Anchor;
};

/**
 * A sentence that cites an entry, set beside the closest sentences of the cited
 * work's abstract. There is no verdict: the person compares the two.
 */
export type CitationEvidence = {
  readonly key: string;
  /** The citing sentence in the manuscript. */
  readonly anchor: Anchor;
  /** As the module sent it; a status this release does not define shows the sentence alone. */
  readonly status: string;
  readonly closest: readonly { readonly sentence: string; readonly position: number }[];
  readonly sourceUrl?: string;
};

export const citationStatuses = [
  "evidence",
  "no_overlap",
  "no_abstract",
  "no_doi",
  "not_in_bib",
  "lookup_failed",
] as const;
export type CitationStatus = (typeof citationStatuses)[number];

export function isKnownCitationStatus(status: string): status is CitationStatus {
  return (citationStatuses as readonly string[]).includes(status);
}

/**
 * What the confirmation page learns from a report's signed link. Only
 * `genuine` carries the code, the date and the counts the report was issued
 * with; every other status, known or not, reads as not confirmed.
 */
export type CheckSummary = {
  readonly status: string;
  readonly code?: string;
  readonly checkedAt?: string;
  readonly total?: number;
  readonly counts?: Readonly<Record<string, number>>;
  /** Entries of the bibliography the check did not cover; absent when it covered all. */
  readonly notChecked?: number;
};

/**
 * The body of one module's work on one document, fetched once when the module
 * reaches a terminal state. There is no score and no counters here on purpose:
 * two sources of the same numbers drift apart, and these numbers are required
 * to add up.
 */
export type ModuleResult = {
  readonly module: ModuleId;
  readonly docId: string;
  readonly attempt: number;
  /**
   * The unit the offsets in this body are counted in, as the body declares it.
   * It is read rather than assumed, and it is held as a plain string rather
   * than as the one value the contract allows: a body that declares another
   * unit is the case the client has to survive, and the findings in it are
   * still findings - they are shown without places instead of being thrown
   * away.
   */
  readonly offsetUnit: string;
  /**
   * The identifier of the request that brought this body, from `X-Request-Id`.
   * It is on the type because it goes on the screen when the body cannot be
   * trusted: a person writing to support with it is quoting the one line in
   * our logs that describes what they actually received.
   */
  readonly requestId?: string;
  readonly issues: readonly Issue[];
  readonly artifacts: readonly Artifact[];
  /** BibCheck: every entry the sources were asked about, in the order of the bibliography. */
  readonly references?: readonly CheckedReference[];
  /** BibCheck: what the verification report carries from the server. */
  readonly verification?: VerificationStamp;
  /** BibCheck: the entries it could not read. */
  readonly unreadReferences?: readonly UnreadReference[];
  /** BibCheck: each citing sentence beside the closest sentences of the cited abstract. */
  readonly citations?: readonly CitationEvidence[];
  /** Cite: how many of the document's sentences were read for claims. */
  readonly claims?: { readonly checked: number; readonly total: number };
  /** Every document whose coordinates appear in this body. */
  readonly texts: readonly {
    readonly docId: string;
    readonly textSha256: string;
    readonly cpLength: number;
  }[];
};
