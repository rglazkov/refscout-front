"use client";

import { manualPlaces, restoreManualPlaces } from "@/lib/anchor";
import {
  editsOf,
  restoreEdits,
  restoreSnapshot,
  snapshotOf,
  type Replacement,
  type TextSnapshot,
} from "@/lib/docs";
import { type BufferItem, moduleIds } from "@/lib/domain";
import {
  attemptOf,
  dropShelvedDocuments,
  setShelvedDocIds,
  shelve,
  shelveDocuments,
  unshelve,
  unshelveDocuments,
  type StoredBody,
  type StoredShelf,
} from "@/lib/storage";
import {
  type PreviousCheck,
  useBufferStore,
  useJobStore,
  usePreviousStore,
} from "@/stores";

import { restoredBodies, setRestoredBodies } from "./restore";

/**
 * The previous check: the finished check "New check" set aside, one press away
 * from coming back.
 *
 * Moving a check aside keeps everything it was - the documents with the edits
 * made to them, the results of every job, the marks on the findings and the
 * places pinned by hand - and opening it makes it the current check again,
 * exactly as it was left. There is one slot: the next "New check" deletes the
 * check that was in it, and asks first.
 *
 * The database holds the check under the keys it already had, with one record
 * marking it as set aside, so a reload finds it where it was. The tab holds it
 * too, so that opening it is the same in a browser that is not saving: the
 * texts in the registry's own memory, the rest here, out of any store.
 */
export type HeldCheck = {
  readonly shelf: StoredShelf;
  readonly cards: readonly BufferItem[];
  readonly snapshots: ReadonlyMap<string, TextSnapshot>;
  readonly edits: ReadonlyMap<string, readonly Replacement[]>;
  readonly bodies: readonly StoredBody[];
};

let held: HeldCheck | null = null;

function summaryOf(check: HeldCheck): PreviousCheck {
  return {
    at: check.shelf.at,
    // The documents of the buffer, not what hangs off them: the first screen
    // names the check by the files a person brought.
    names: check.cards
      .filter((card) => card.attachedTo === undefined)
      .map((card) => card.name),
  };
}

/** Puts a check in the slot, or empties it, and tells the first screen. */
export function holdPrevious(check: HeldCheck | null): void {
  held = check;
  usePreviousStore.getState().setPrevious(check === null ? null : summaryOf(check));
}

/**
 * Sets the check on screen aside. The bodies are the ones the screen has in
 * hand; the ones read back at start-up are added to them.
 *
 * The caller empties the buffer and the job afterwards, as it did before there
 * was a slot: what stays behind in the database is exactly what this marked.
 */
export function setCurrentCheckAside(inHand: readonly StoredBody[]): void {
  const items = useBufferStore.getState().items;
  const job = useJobStore.getState();
  const docIds = items.map((item) => item.id);
  const ours = new Set(docIds);

  const shelf: StoredShelf = {
    at: Date.now(),
    docIds,
    job: job.job,
    earlier: job.earlier,
    marks: { fixed: job.fixed, ignored: job.ignored, accepted: job.accepted },
    manual: manualPlaces(),
  };

  const snapshots = new Map<string, TextSnapshot>();
  const edits = new Map<string, readonly Replacement[]>();
  for (const docId of docIds) {
    const snapshot = snapshotOf(docId);
    if (snapshot !== undefined) snapshots.set(docId, snapshot);
    const regions = editsOf(docId);
    if (regions.length > 0) edits.set(docId, regions);
  }

  const bodies = new Map<string, StoredBody>();
  for (const body of [...restoredBodies(), ...inHand]) {
    if (!ours.has(body.docId)) continue;
    bodies.set(`${body.docId}:${body.module}:${body.ref}:${attemptOf(body)}`, body);
  }

  void shelve(shelf, held?.shelf.docIds ?? [], moduleIds);
  shelveDocuments(docIds);
  holdPrevious({ shelf, cards: items, snapshots, edits, bodies: [...bodies.values()] });
}

/**
 * Makes the previous check the current one again. It is offered only on the
 * empty first screen, so there is nothing on screen for it to replace; asked
 * with documents in the buffer it does nothing.
 */
export function openPrevious(): void {
  const check = held;
  if (check === null || useBufferStore.getState().items.length > 0) return;

  void unshelve(check.shelf);
  unshelveDocuments();
  for (const [docId, snapshot] of check.snapshots) restoreSnapshot(docId, snapshot);
  for (const [docId, regions] of check.edits) restoreEdits(docId, regions);
  restoreManualPlaces(check.shelf.manual);
  setRestoredBodies(check.bodies);

  useBufferStore.setState({ items: [...check.cards] });
  useJobStore.setState({
    job: check.shelf.job,
    earlier: check.shelf.earlier,
    intent: null,
    fixed: check.shelf.marks?.fixed ?? {},
    ignored: check.shelf.marks?.ignored ?? {},
    accepted: check.shelf.marks?.accepted ?? {},
  });
  holdPrevious(null);
}

/**
 * Forgets the previous check in this tab. Signing out empties the stores whole,
 * and the slot goes with them; this is the half of it that lives in memory.
 */
export function forgetPrevious(): void {
  setShelvedDocIds([]);
  dropShelvedDocuments();
  holdPrevious(null);
}
