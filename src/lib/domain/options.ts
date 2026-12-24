/**
 * The PreSubmit sub-checks, in the order their switches stand on the card. The
 * first six belong to every venue; the last exists only for a venue whose
 * profile brings it, and its switch appears only once such a venue is chosen.
 */
export const presubmitChecks = [
  "structure",
  "venue-compliance",
  "bibliography",
  "double-blind",
  "citation-style",
  "publication-quality",
  "neurips-checklist",
] as const;

export type PresubmitCheck = (typeof presubmitChecks)[number];

/** The sub-checks every venue has, and every document without a venue too. */
export const commonPresubmitChecks: readonly PresubmitCheck[] = presubmitChecks.filter(
  (check) => check !== "neurips-checklist",
);

/**
 * The settings of the checks. They belong to a document rather than to the job:
 * two manuscripts in one buffer are two manuscripts with two subject areas and
 * two key formats, and a single job-wide snapshot could not describe that. The
 * snapshot is sent in full with every document, so that a re-run inside the job
 * is unambiguous.
 */
export type CheckOptions = {
  readonly bibcheck: {
    readonly verifyLive: boolean;
    readonly showOrphans: boolean;
    readonly unifyKeys: boolean;
    readonly keyFormat:
      "author-year" | "author-year-title" | "author-title-year" | "numeric";
    readonly sortBy: "author" | "year" | "title" | "key" | "cited-order" | "original";
    readonly countCommented: boolean;
  };
  readonly glossary: { readonly domain?: string };
  /**
   * The PreSubmit sub-checks this document runs, by the ones switched on. A
   * sub-check a venue brings along is in the list from the start, so that it
   * is on the moment the venue that has it is chosen; what is actually sent is
   * worked out from this list and the venue together, by `presubmitChecksToSend`.
   */
  readonly presubmit: { readonly checks: readonly PresubmitCheck[] };
  /**
   * Cite reads a piece of writing and proposes sources for the claims in it.
   * `source` says which piece: the whole document the check is ticked on, or a
   * paragraph or draft section pasted into the box on the card. The excerpt is
   * carried here because it is a setting of this document's Cite run and of
   * nothing else, and it is the text the answer will be about.
   */
  readonly cite: {
    readonly source: "document" | "excerpt";
    readonly excerpt?: string;
    /**
     * The subject area the manuscript is written in, in the person's own
     * words. It tells the search for candidates which science to look in.
     */
    readonly field?: string;
    readonly maxPerClaim: number;
    readonly instructions?: string;
  };
};

/**
 * What a document arrives with. Every field the product has is here from the
 * start; they simply stop being the first thing a person sees, and live in the
 * "configure" disclosure on the document's own card.
 */
export const defaultOptions: CheckOptions = {
  bibcheck: {
    verifyLive: true,
    showOrphans: true,
    unifyKeys: false,
    keyFormat: "author-year",
    sortBy: "author",
    countCommented: false,
  },
  glossary: {},
  presubmit: { checks: presubmitChecks },
  cite: { source: "document", maxPerClaim: 3 },
};

/**
 * The sub-checks a document's switches stand for, given the venue it has.
 *
 * Checking against the venue's rules needs a venue, so it is offered and sent
 * only once one is set, whichever way it was brought. A sub-check that only one
 * venue has is offered and sent only with that venue's profile.
 */
export function presubmitChecksOffered(
  venue: { readonly adds?: readonly PresubmitCheck[] } | undefined,
): readonly PresubmitCheck[] {
  const adds = venue?.adds ?? [];
  return presubmitChecks.filter(
    (check) => commonPresubmitChecks.includes(check) || adds.includes(check),
  );
}

/**
 * The venue as it can be sent, or none. A profile from the list travels by its
 * id. The other three travel by the document carrying their text, so one whose
 * text never arrived - an address that would not load - is not a venue the
 * server could read, and the check runs as it does without one.
 */
export function sendableVenue<
  V extends { readonly kind: string; readonly venueId?: string; readonly docId?: string },
>(venue: V | undefined): V | undefined {
  if (venue === undefined) return undefined;
  if (venue.kind === "known") return venue.venueId === undefined ? undefined : venue;
  return venue.docId === undefined ? undefined : venue;
}

/** What goes into the job: the switches that are on, among those the venue allows. */
export function presubmitChecksToSend(
  options: CheckOptions,
  venue: { readonly adds?: readonly PresubmitCheck[] } | undefined,
): PresubmitCheck[] {
  return presubmitChecksOffered(venue).filter(
    (check) =>
      options.presubmit.checks.includes(check) &&
      (check !== "venue-compliance" || venue !== undefined),
  );
}

/**
 * The settings of a card read back from storage, brought to the present shape.
 *
 * A card written by an earlier build is somebody's work, and the settings on it
 * are choices they made, so they are carried forward rather than reset. The one
 * change in shape so far: PreSubmit had a single double-blind switch, and it
 * now has a switch per sub-check. A double-blind switch that was off becomes
 * every sub-check but that one; one that was on becomes all of them. A field
 * the stored card does not have takes its default.
 */
export function upgradeStoredOptions(stored: unknown): CheckOptions {
  const raw = (stored ?? {}) as Record<string, Record<string, unknown> | undefined>;
  const presubmit = raw.presubmit ?? {};
  const checks = Array.isArray(presubmit.checks)
    ? presubmitChecks.filter((check) => (presubmit.checks as unknown[]).includes(check))
    : presubmit.anonymity === false
      ? presubmitChecks.filter((check) => check !== "double-blind")
      : [...presubmitChecks];
  return {
    bibcheck: { ...defaultOptions.bibcheck, ...(raw.bibcheck ?? {}) },
    glossary: { ...defaultOptions.glossary, ...(raw.glossary ?? {}) },
    presubmit: { checks },
    cite: { ...defaultOptions.cite, ...(raw.cite ?? {}) },
  };
}
