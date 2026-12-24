import { type Place } from "@/lib/domain";

import {
  EARLIER_KEY,
  INTENT_KEY,
  JOB_KEY,
  MANUAL_KEY,
  MARKS_KEY,
  SHELF_KEY,
  bodyKey,
  cardKey,
  docIdOf,
  documentKey,
  editsKey,
  journalPrefix,
  kindOf,
  snapshotKey,
} from "./records";
import { type StoredMarks } from "./results";
import { type StoredJob } from "./session";
import { commit } from "./writer";

/**
 * The previous check: the one "New check" set aside rather than destroyed.
 *
 * Its documents, the edits made to them, the bodies the modules returned and
 * the snapshots of what was sent stay in the stores under the keys they already
 * have. Moving the check aside writes one record - the mark naming its
 * documents, with the jobs, the marks and the places pinned by hand that
 * belonged to its results - and copies no text. Opening it again takes the mark
 * away. There is one slot: setting a check aside deletes the one that was
 * there.
 */
export type StoredShelf = {
  /** When the check was set aside, which is what the first screen dates it by. */
  readonly at: number;
  /** Every document of the check, attachments included. */
  readonly docIds: readonly string[];
  readonly job: StoredJob | null;
  readonly earlier: readonly StoredJob[];
  readonly marks: StoredMarks | null;
  readonly manual: ReadonlyArray<readonly [string, Place]>;
};

/** The kinds of record written about one document, which belong to whoever holds it. */
const perDocument = new Set(["doc", "card", "log", "snap", "edits", "body"]);

let shelved: ReadonlySet<string> = new Set();

/** The documents that belong to the previous check rather than the current one. */
export function shelvedDocIds(): ReadonlySet<string> {
  return shelved;
}

/** Said once the stores have been read, and on every move of the mark. */
export function setShelvedDocIds(docIds: readonly string[]): void {
  shelved = new Set(docIds);
}

/**
 * Whether a key belongs to the previous check. Emptying the buffer keeps these:
 * "Clear all" is about the check on screen, not the one set aside.
 */
export function isShelvedKey(key: string): boolean {
  if (key === SHELF_KEY) return true;
  return perDocument.has(kindOf(key)) && shelved.has(docIdOf(key));
}

/** Everything written about these documents, in one write's stores. */
function deleteDocuments(
  stores: Parameters<Parameters<typeof commit>[0]>[0],
  docIds: readonly string[],
  modules: readonly string[],
): void {
  for (const docId of docIds) {
    stores.documents.delete(documentKey(docId));
    stores.documents.delete(cardKey(docId));
    stores.documents.deleteUnder(journalPrefix(docId));
    stores.session.delete(snapshotKey(docId));
    stores.session.delete(editsKey(docId));
    for (const moduleId of modules) stores.results.delete(bodyKey(docId, moduleId));
  }
}

/**
 * Sets the current check aside, in one transaction: the check that was in the
 * slot is deleted, the mark for this one is written, and the records of the
 * session and the results that only one check can hold leave the current
 * check's place.
 */
export function shelve(
  next: StoredShelf,
  dropping: readonly string[],
  modules: readonly string[],
): Promise<void> {
  setShelvedDocIds(next.docIds);
  return commit((stores) => {
    deleteDocuments(stores, dropping, modules);
    stores.session.put({ key: SHELF_KEY, ...next });
    stores.session.delete(JOB_KEY);
    stores.session.delete(EARLIER_KEY);
    stores.session.delete(INTENT_KEY);
    stores.results.delete(MARKS_KEY);
    stores.results.delete(MANUAL_KEY);
  });
}

/** Makes the previous check the current one again, and empties the slot. */
export function unshelve(shelf: StoredShelf): Promise<void> {
  setShelvedDocIds([]);
  return commit((stores) => {
    stores.session.delete(SHELF_KEY);
    if (shelf.job !== null) stores.session.put({ key: JOB_KEY, ...shelf.job });
    if (shelf.earlier.length > 0) {
      stores.session.put({ key: EARLIER_KEY, jobs: shelf.earlier });
    }
    if (shelf.marks !== null) stores.results.put({ key: MARKS_KEY, ...shelf.marks });
    if (shelf.manual.length > 0) {
      stores.results.put({ key: MANUAL_KEY, places: shelf.manual });
    }
  });
}

/** Deletes the previous check whole: its documents and its mark. */
export function dropShelf(
  docIds: readonly string[],
  modules: readonly string[],
): Promise<void> {
  setShelvedDocIds([]);
  return commit((stores) => {
    deleteDocuments(stores, docIds, modules);
    stores.session.delete(SHELF_KEY);
  });
}
