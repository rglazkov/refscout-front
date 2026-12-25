import {
  type CheckedReference,
  type Issue,
  type ReferenceVerdict,
  type Severity,
  isKnownVerdict,
} from "@/lib/domain";
import { type FindingFilter } from "@/stores";

/**
 * How the findings of one check are laid out in its card: which of them stand
 * together, and which of them the filters leave in view.
 *
 * Everything here is a view. Nothing is dropped and nothing is merged in the
 * result itself: a group is the same findings drawn as one row until the person
 * asks for all of them, a filter decides what is drawn and never what was found,
 * and the counters beside the list keep counting the whole result.
 */

/** One line of findings as it is drawn. */
export type IssueLine =
  | { readonly kind: "single"; readonly issue: Issue }
  | {
      /** Two or more findings with one code, folded into one row. */
      readonly kind: "group";
      readonly code: string;
      readonly issues: readonly Issue[];
    };

/** One line of checked bibliography entries as it is drawn. */
export type ReferenceLine =
  | { readonly kind: "reference"; readonly reference: CheckedReference }
  | {
      /** Two or more checked entries with one verdict, folded into one row. */
      readonly kind: "references";
      readonly verdict: string;
      readonly references: readonly CheckedReference[];
    };

/** One line of the list as it is drawn. */
export type FindingLine = IssueLine | ReferenceLine;

/** What the filters over a card can offer, counted over the whole result. */
export type FilterChoices = {
  readonly all: number;
  readonly critical: number;
  readonly warning: number;
  /** Checked entries confirmed by a source; the segment offers them when there are any. */
  readonly verified: number;
  /** The segment stands over a card that holds two of the three kinds at least. */
  readonly levels: boolean;
  /** One chip per code, in the order the codes first appear. */
  readonly types: readonly FindingType[];
};

/** One kind of finding in a card: its code, how to name it, and how many there are. */
export type FindingType = {
  readonly code: string;
  /** The first finding of the kind, whose phrase names it when nothing shorter does. */
  readonly first: Issue;
  readonly count: number;
};

export function filterChoices(
  issues: readonly Issue[],
  rows: readonly CheckedReference[] = [],
): FilterChoices {
  let critical = 0;
  let warning = 0;
  let verified = 0;
  for (const row of rows) {
    const level = referenceLevel(shownVerdict(row));
    if (level === "critical") critical += 1;
    if (level === "warning") warning += 1;
    if (level === "verified") verified += 1;
  }
  const types = new Map<string, { code: string; first: Issue; count: number }>();
  for (const issue of issues) {
    if (issue.severity === "critical") critical += 1;
    if (issue.severity === "warning") warning += 1;
    const type = types.get(issue.code);
    if (type === undefined) {
      types.set(issue.code, { code: issue.code, first: issue, count: 1 });
    } else {
      type.count += 1;
    }
  }
  const kinds = [critical, warning, verified].filter((count) => count > 0).length;
  return {
    all: issues.length + rows.length,
    critical,
    warning,
    verified,
    levels: kinds >= 2,
    types: types.size > 1 ? [...types.values()] : [],
  };
}

export function passes(issue: Issue, filter: FindingFilter): boolean {
  if (filter.level !== "all" && issue.severity !== filter.level) return false;
  return filter.codes.length === 0 || filter.codes.includes(issue.code);
}

/**
 * The findings a filter leaves in view, in their own order.
 *
 * A filter that names a code the card does not hold - a chip left on from a
 * result that has since been replaced - is read as no choice at all, so it can
 * never leave a card empty for a reason that is not on screen.
 */
export function visibleFindings(
  issues: readonly Issue[],
  filter: FindingFilter,
): readonly Issue[] {
  const present = new Set(issues.map((issue) => issue.code));
  const codes = filter.codes.filter((code) => present.has(code));
  const effective = { level: filter.level, codes };
  if (effective.level === "all" && codes.length === 0) return issues;
  return issues.filter((issue) => passes(issue, effective));
}

/**
 * Findings of one code stand as one row from two of them on, placed where the
 * first of them stood; a code that occurs once is an ordinary row. A group that
 * has been opened is its findings again, one row each, standing together where
 * the group stood - so they unfold out of the row that was pressed.
 */
export function findingLines(
  issues: readonly Issue[],
  opened: (code: string) => boolean,
): readonly IssueLine[] {
  const byCode = new Map<string, Issue[]>();
  for (const issue of issues) {
    const members = byCode.get(issue.code);
    if (members === undefined) byCode.set(issue.code, [issue]);
    else members.push(issue);
  }

  const lines: IssueLine[] = [];
  const placed = new Set<string>();
  for (const issue of issues) {
    if (placed.has(issue.code)) continue;
    placed.add(issue.code);
    const members = byCode.get(issue.code) ?? [issue];
    if (members.length >= 2 && !opened(issue.code)) {
      lines.push({ kind: "group", code: issue.code, issues: members });
    } else {
      for (const member of members) lines.push({ kind: "single", issue: member });
    }
  }
  return lines;
}

/**
 * The severity a group is drawn in: that of its most serious finding, so a
 * critical finding is never shown on the ground of a lesser one.
 */
export function strongest(issues: readonly Issue[]): Severity {
  if (issues.some((issue) => issue.severity === "critical")) return "critical";
  if (issues.some((issue) => issue.severity === "warning")) return "warning";
  return "info";
}

/** How many findings a list of lines stands for. */
export function findingsIn(lines: readonly FindingLine[]): number {
  return lines.reduce(
    (sum, line) =>
      sum + (line.kind === "group" ? line.issues.length : line.kind === "single" ? 1 : 0),
    0,
  );
}

/**
 * The tone a checked entry stands on, by its verdict: the colour of the row and
 * of the mark on it. A verdict this release does not define stands on the plain
 * ground, the way an informational finding does.
 */
export type ReferenceTone = "ok" | "critical" | "warning" | "info";

export function referenceTone(verdict: string): ReferenceTone {
  switch (verdict) {
    case "verified":
      return "ok";
    case "retracted":
      return "critical";
    case "mismatch":
    case "not-found":
      return "warning";
    default:
      // `partial`, `unchecked`, `unverifiable` and a noted difference leave the
      // question open, so they read as neither a pass nor a failure.
      return "info";
  }
}

/**
 * The verdict a row is drawn under. A mismatch the module expected - a preprint
 * cited with the year after its record's - reads as a note, apart from the
 * differences that need a look; every other row is drawn under its verdict.
 */
export function shownVerdict(row: {
  readonly verdict: string;
  readonly note?: unknown;
}): string {
  return row.verdict === "mismatch" && row.note !== undefined ? NOTED : row.verdict;
}

/** The verdict-like name of a mismatch the module expected. */
export const NOTED = "noted";

/** The position of the level segment a checked entry falls under, if any but "All". */
function referenceLevel(verdict: string): "critical" | "warning" | "verified" | null {
  const tone = referenceTone(verdict);
  if (tone === "ok") return "verified";
  if (tone === "critical" || tone === "warning") return tone;
  return null;
}

/** The order rows of entries stand in after the findings: the serious first. */
const VERDICT_ORDER: readonly string[] = [
  "retracted",
  "mismatch",
  "not-found",
  "partial",
  NOTED,
  "unchecked",
  "unverifiable",
  "verified",
];

function orderOf(verdict: string): number {
  const index = VERDICT_ORDER.indexOf(verdict);
  return index === -1 ? VERDICT_ORDER.length - 1 : index;
}

/**
 * The checked entries that stand as rows of their own. A verified entry always
 * does - it is verified even when a finding is also about it. An entry of any
 * other verdict shows its result in the row of the finding about it, and stands
 * as a row of its own only when no finding in the card is.
 */
export function referenceRows(
  references: readonly CheckedReference[],
  issues: readonly Issue[],
): readonly CheckedReference[] {
  if (references.length === 0) return references;
  const present = new Set(issues.map((issue) => issue.issueId));
  return references.filter(
    (reference) =>
      reference.verdict === "verified" ||
      !reference.issueIds.some((issueId) => present.has(issueId)),
  );
}

/**
 * The entries a filter leaves in view. They have no type, so a chosen type chip
 * leaves none of them; the level segment keeps the ones of its level.
 */
export function visibleReferences(
  rows: readonly CheckedReference[],
  issues: readonly Issue[],
  filter: FindingFilter,
): readonly CheckedReference[] {
  const present = new Set(issues.map((issue) => issue.code));
  if (filter.codes.some((code) => present.has(code))) return [];
  if (filter.level === "all") return rows;
  return rows.filter((row) => referenceLevel(shownVerdict(row)) === filter.level);
}

/**
 * The rows of entries in the order they are drawn: by verdict, the serious
 * first, and within a verdict in the order of the bibliography. Entries of one
 * verdict stand as one row from two of them on, by the same rule as findings
 * of one code.
 */
export function referenceLines(
  rows: readonly CheckedReference[],
  opened: (verdict: string) => boolean,
): readonly ReferenceLine[] {
  const byVerdict = new Map<string, CheckedReference[]>();
  for (const row of rows) {
    const verdict = shownVerdict(row);
    const members = byVerdict.get(verdict);
    if (members === undefined) byVerdict.set(verdict, [row]);
    else members.push(row);
  }
  const verdicts = [...byVerdict.keys()].sort(
    (left, right) => orderOf(left) - orderOf(right),
  );
  const lines: ReferenceLine[] = [];
  for (const verdict of verdicts) {
    const members = byVerdict.get(verdict) ?? [];
    if (members.length >= 2 && !opened(verdict)) {
      lines.push({ kind: "references", verdict, references: members });
    } else {
      for (const reference of members) lines.push({ kind: "reference", reference });
    }
  }
  return lines;
}

/**
 * Whether a source left this entry open, so that checking it again can say more:
 * nothing could be established at all, or some of its fields went uncompared.
 */
export function isOpenReference(reference: {
  readonly verdict: string;
  readonly notCompared?: readonly string[];
}): boolean {
  return reference.verdict === "unchecked" || (reference.notCompared?.length ?? 0) > 0;
}

/** How many entries carried each verdict, for the line under the score. */
export function verdictCounts(
  references: readonly { readonly verdict: string }[],
): Readonly<Record<ReferenceVerdict, number>> {
  const counts: Record<ReferenceVerdict, number> = {
    verified: 0,
    mismatch: 0,
    partial: 0,
    retracted: 0,
    "not-found": 0,
    unchecked: 0,
    unverifiable: 0,
  };
  for (const reference of references) {
    if (isKnownVerdict(reference.verdict)) counts[reference.verdict] += 1;
  }
  return counts;
}

/**
 * The findings of a check in the order they are read: the most serious first.
 * A module sends them in the order it worked in - the form of the entries
 * before the databases - and read in that order a retracted paper stood under
 * a remark about capital letters. Within a severity, what a database said
 * about a reference comes before what the file's own form says, and findings
 * that are equal in both keep the order the module gave them.
 */
export function bySeriousness(issues: readonly Issue[]): readonly Issue[] {
  return issues
    .map((issue, index) => ({ issue, index }))
    .sort(
      (left, right) =>
        SEVERITY_RANK[left.issue.severity] - SEVERITY_RANK[right.issue.severity] ||
        codeRank(left.issue.code) - codeRank(right.issue.code) ||
        left.index - right.index,
    )
    .map(({ issue }) => issue);
}

const SEVERITY_RANK: Readonly<Record<Severity, number>> = {
  critical: 0,
  warning: 1,
  info: 2,
};

/**
 * What a finding of BibCheck says about the reference it names, for the codes
 * that are the result of looking a reference up. Every other code is about the
 * form of the file and names no result.
 */
const VERDICT_OF_CODE: Readonly<Record<string, ReferenceVerdict>> = {
  RETRACTED_ENTRY: "retracted",
  REFERENCE_MISMATCH: "mismatch",
  REFERENCE_NOT_FOUND: "not-found",
  REFERENCE_PARTIAL_MATCH: "partial",
  REFERENCE_NOT_FULLY_COMPARED: "partial",
  REFERENCE_UNCHECKED: "unchecked",
  REFERENCE_GREY_LITERATURE: "unverifiable",
};

export function verdictOfCode(code: string): ReferenceVerdict | undefined {
  return Object.hasOwn(VERDICT_OF_CODE, code) ? VERDICT_OF_CODE[code] : undefined;
}

const CODE_ORDER: readonly string[] = [
  "RETRACTED_ENTRY",
  "MISSING_CITATION",
  "REFERENCE_MISMATCH",
  "REFERENCE_NOT_FOUND",
  "REFERENCE_PARTIAL_MATCH",
  "REFERENCE_NOT_FULLY_COMPARED",
  "REFERENCE_UNCHECKED",
  "REFERENCE_GREY_LITERATURE",
];

function codeRank(code: string): number {
  const index = CODE_ORDER.indexOf(code);
  return index === -1 ? CODE_ORDER.length : index;
}

/** The outcomes of looking references up, in the order they are named: the serious first. */
export const SUMMARY_ORDER: readonly ReferenceVerdict[] = [
  "retracted",
  "mismatch",
  "not-found",
  "partial",
  "unchecked",
  "unverifiable",
  "verified",
];

/**
 * What one BibCheck result says about the references, as numbers.
 *
 * With the list of every checked reference (the server's verification data) it
 * is the whole account: how many were checked, of how many, and how each came
 * out. Without that list the result holds findings only, so the account is of
 * the references that have one: how many need a look and why. How many were
 * checked and how many matched is then not known here, and nothing is said
 * about it - a number worked out from a score would be a guess.
 */
export type ReferenceSummary = {
  /** Every checked reference is counted, the matching ones included. */
  readonly complete: boolean;
  /** References the sources were asked about; known only when `complete`. */
  readonly checked?: number;
  /** Entries in the bibliography, when it holds more than were checked. */
  readonly total?: number;
  readonly counts: Readonly<Record<ReferenceVerdict, number>>;
  /** References with any outcome other than a match. */
  readonly attention: number;
};

export function referenceSummary(
  issues: readonly Issue[],
  references: readonly { readonly verdict: string }[],
  total?: number,
): ReferenceSummary | null {
  if (references.length > 0) {
    const counts = verdictCounts(references);
    return {
      complete: true,
      checked: references.length,
      ...(total !== undefined && total > references.length ? { total } : {}),
      counts,
      attention: references.length - counts.verified,
    };
  }
  const verdicts = issues.flatMap((issue) => {
    const verdict = verdictOfCode(issue.code);
    return verdict === undefined ? [] : [{ verdict }];
  });
  if (verdicts.length === 0) return null;
  return {
    complete: false,
    counts: verdictCounts(verdicts),
    attention: verdicts.length,
  };
}
