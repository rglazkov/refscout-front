import { capabilities, type Tier } from "@/lib/entitlements";
import { type CheckOptions, defaultOptions, type ModuleId } from "@/lib/domain";

/**
 * One record per check, and the only place a check is described.
 *
 * The document's card, the plan, the progress and the results build themselves
 * from these records: the card draws a toggle and a settings panel per record,
 * the plan draws each record's line, and the results draw a card per record. So
 * a new check enters the product as four pieces - its record here, its settings
 * panel, its result renderer and its lines in the dictionary - and the buffer,
 * the plan, the progress and the results take it without a change. On the wire
 * it needs a module identifier of its own, agreed with the backend.
 *
 * What a record says about the screens - which panel holds its settings, which
 * component draws its results - is said in `features/checks`, under the same
 * identifier. Those are components of the screens, and the screens are loaded on
 * their own after the page around them; a record here that imported them would
 * pull every check's interface into every page that reads the list.
 *
 * The progress needs nothing from a record: the server names the stages of a
 * run, and the screen draws whatever stages it is given.
 */
export type CheckRecord = {
  /** The module identifier, as the API names it. Its name on screen comes from the dictionary. */
  readonly id: ModuleId;
  /** What a document arrives with in this check's settings panel. */
  readonly defaults: CheckOptions[keyof CheckOptions] | undefined;
  /**
   * Whether the check reads a second text beside the document - the
   * bibliography BibCheck reads, the glossary file Glossary reads. Without it
   * the check still runs and does less, and the plan says so.
   */
  readonly readsCompanion: boolean;
  /** The paid boundary, as the one table of rights states it. */
  readonly tier: Tier;
  /** Whether an account gets one run of it before paying. */
  readonly trial: boolean;
  /**
   * Whether its results open over the page rather than unfolding in the grid
   * of cards. Cite proposes sources, and a claim with its candidates is a
   * screenful, which a card in a row of cards cannot hold.
   */
  readonly opensOver: boolean;
  /** What the count on its result card counts when there is no score. */
  readonly counts: "findings" | "claims";
  /**
   * Whether its findings are what the databases said about references. Its
   * result card then leads with the references counted - how many were checked
   * and how each came out - before any score.
   */
  readonly countsReferences: boolean;
};

function rights(id: ModuleId): { readonly tier: Tier; readonly trial: boolean } {
  const entry = capabilities.find((capability) => capability.id === id);
  return { tier: entry?.tier ?? "free", trial: entry?.trial ?? false };
}

export const checkRecords: readonly CheckRecord[] = [
  {
    id: "bibcheck",
    defaults: defaultOptions.bibcheck,
    readsCompanion: true,
    ...rights("bibcheck"),
    opensOver: false,
    counts: "findings",
    countsReferences: true,
  },
  {
    id: "glossary",
    defaults: defaultOptions.glossary,
    readsCompanion: true,
    ...rights("glossary"),
    opensOver: false,
    counts: "findings",
    countsReferences: false,
  },
  {
    id: "presubmit",
    defaults: defaultOptions.presubmit,
    readsCompanion: false,
    ...rights("presubmit"),
    opensOver: false,
    counts: "findings",
    countsReferences: false,
  },
  {
    id: "cite",
    defaults: defaultOptions.cite,
    readsCompanion: false,
    ...rights("cite"),
    opensOver: true,
    counts: "claims",
    countsReferences: false,
  },
];
