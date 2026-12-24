import {
  type DocContent,
  type IntakeDraft,
  type Place,
  type RunIntent,
  type TextChange,
} from "@/lib/domain";

import { announceDiscarded, unavailable } from "./mode";
import { available, migrationDiscarded } from "./db";
import { type DocumentRecord, type JournalRecord } from "./documents";
import { type StoredBody, type StoredMarks } from "./results";
import {
  type StoredJob,
  type StoredRegions,
  type StoredSnapshot,
  type StoredView,
} from "./session";
import {
  DRAFT_KEY,
  EARLIER_KEY,
  INTENT_KEY,
  JOB_KEY,
  MANUAL_KEY,
  MARKS_KEY,
  SHELF_KEY,
  VIEW_KEY,
  docIdOf,
  kindOf,
} from "./records";
import { setShelvedDocIds, type StoredShelf } from "./shelf";
import { abandoned } from "./sweep";
import { readAll } from "./writer";

/**
 * Everything the database has, read once as the application starts.
 *
 * There is one way back in and it is this: the address bar holds nothing, no
 * link carries a job, and it makes no difference whether the tab was reloaded
 * with F5, restored by the browser, or came back from the sign-in page or from
 * the payment provider. All of those are the same start, and all of them find
 * the same work where it was left. Somebody who bought Pro for the sake of one
 * check comes back to their buffer rather than to an empty screen.
 */

export type RestoredDocument = {
  readonly docId: string;
  readonly content: DocContent;
  readonly head: {
    readonly revision: number;
    readonly seq: number;
    readonly chars: number;
    readonly entries: number;
  };
};

export type Restored = {
  readonly documents: readonly RestoredDocument[];
  /** The card of each document, as the buffer store held it. */
  readonly cards: readonly unknown[];
  readonly job: StoredJob | null;
  /** The jobs before the latest one, oldest first. */
  readonly earlier: readonly StoredJob[];
  readonly intent: RunIntent | null;
  readonly draft: IntakeDraft | null;
  readonly view: StoredView | null;
  readonly snapshots: ReadonlyMap<string, StoredSnapshot>;
  readonly edits: ReadonlyMap<string, StoredRegions>;
  readonly bodies: readonly StoredBody[];
  readonly marks: StoredMarks | null;
  readonly manual: ReadonlyArray<readonly [string, Place]>;
  /**
   * The documents nobody has touched inside the keeping period. They are left
   * out of everything above and handed back so that the sweep can remove them,
   * which is the one place the period is acted on.
   */
  readonly stale: readonly string[];
  /**
   * The check "New check" set aside, with everything read about its documents.
   * None of it is in the fields above: those are the check on screen.
   */
  readonly previous: RestoredShelf | null;
  /** Whether a previous check was found and is past the keeping period. */
  readonly shelfStale: boolean;
};

export type RestoredShelf = {
  readonly shelf: StoredShelf;
  readonly documents: readonly RestoredDocument[];
  readonly cards: readonly unknown[];
  readonly snapshots: ReadonlyMap<string, StoredSnapshot>;
  readonly edits: ReadonlyMap<string, StoredRegions>;
  readonly bodies: readonly StoredBody[];
};

const empty: Restored = {
  documents: [],
  cards: [],
  job: null,
  earlier: [],
  intent: null,
  draft: null,
  view: null,
  snapshots: new Map(),
  edits: new Map(),
  bodies: [],
  marks: null,
  manual: [],
  stale: [],
  previous: null,
  shelfStale: false,
};

/**
 * Puts a document's text back together: the last whole copy that was written,
 * with every transaction recorded after it replayed over the top.
 *
 * The replay runs from the last change of a transaction to the first, because
 * all of them were measured against the text as it stood before any of them.
 * Going forwards would leave the later ones describing positions the earlier
 * ones have already moved.
 */
export function replay(text: string, journal: readonly JournalRecord[]): string {
  let current = text;
  for (const entry of journal) {
    const changes = [...entry.changes];
    for (let at = changes.length - 1; at >= 0; at -= 1) {
      const change = changes[at];
      if (change === undefined) continue;
      if (change.from < 0 || change.to > current.length || change.from > change.to) {
        // A journal that does not fit the text it is replayed over describes
        // another revision of the document. The last whole copy is the true
        // thing that can still be said, so the replay stops there rather than
        // producing a text nobody ever typed.
        return current;
      }
      current = current.slice(0, change.from) + change.insert + current.slice(change.to);
    }
  }
  return current;
}

export async function hydrate(): Promise<Restored> {
  // A browser with no IndexedDB at all - a private window, or one with storage
  // switched off. The application works entirely in the tab from here, and the
  // screen says so: it is the first moment we can know, and the last moment at
  // which saying nothing would still be honest.
  if (!available()) {
    unavailable("absent");
    return empty;
  }

  const [documentRows, sessionRows, resultRows] = await Promise.all([
    readAll("documents"),
    readAll("session"),
    readAll("results"),
  ]);

  if (migrationDiscarded()) announceDiscarded();

  const shelfRow = sessionRows.find((row) => row.key === SHELF_KEY) as
    (StoredShelf & { readonly key: string }) | undefined;
  const shelvedIds = new Set(shelfRow?.docIds ?? []);

  const stale = new Set(
    abandoned(documentRows as unknown as readonly DocumentRecord[], Date.now()),
  );
  // The previous check is kept or swept as one: a check missing some of its
  // documents is not the check that was set aside. It goes once none of its
  // documents has been touched inside the keeping period.
  const shelfStale =
    shelfRow !== undefined && [...shelvedIds].every((docId) => stale.has(docId));
  for (const docId of shelvedIds) {
    if (shelfStale) stale.add(docId);
    else stale.delete(docId);
  }
  setShelvedDocIds(shelfStale ? [] : [...shelvedIds]);

  const docs = new Map<string, DocumentRecord>();
  const journals = new Map<string, JournalRecord[]>();
  const cards: unknown[] = [];
  const shelvedCards: unknown[] = [];

  for (const row of documentRows) {
    const kind = kindOf(row.key);
    if (stale.has((row as { docId?: string }).docId ?? "")) continue;
    if (kind === "doc") docs.set((row as DocumentRecord).docId, row as DocumentRecord);
    else if (kind === "card") {
      const docId = (row as { docId?: string }).docId ?? "";
      (shelvedIds.has(docId) ? shelvedCards : cards).push(
        (row as unknown as { item: unknown }).item,
      );
    } else if (kind === "log") {
      const entry = row as JournalRecord;
      const list = journals.get(entry.docId) ?? [];
      list.push(entry);
      journals.set(entry.docId, list);
    }
  }

  const documents: RestoredDocument[] = [];
  const shelvedDocuments: RestoredDocument[] = [];
  for (const [docId, record] of docs) {
    const journal = (journals.get(docId) ?? [])
      .filter((entry) => entry.revision > record.snapshotRevision)
      .sort((left, right) => left.seq - right.seq);
    const text = replay(record.text, journal);
    const last = journal.at(-1);
    (shelvedIds.has(docId) ? shelvedDocuments : documents).push({
      docId,
      content: {
        text,
        originalSha256: record.originalSha256,
        ...(record.pages === undefined ? {} : { pages: record.pages }),
        ...(record.bibEntries === undefined ? {} : { bibEntries: record.bibEntries }),
        ...(record.meta === undefined ? {} : { meta: record.meta }),
        hadBom: record.hadBom,
        eol: record.eol,
      },
      head: {
        revision: last?.revision ?? record.snapshotRevision,
        seq: last?.seq ?? 0,
        chars: journal.reduce(
          (sum, entry) => sum + entry.changes.reduce(insertedLength, 0),
          0,
        ),
        entries: journal.length,
      },
    });
  }

  let job: StoredJob | null = null;
  let earlier: readonly StoredJob[] = [];
  let intent: RunIntent | null = null;
  let draft: IntakeDraft | null = null;
  let view: StoredView | null = null;
  const snapshots = new Map<string, StoredSnapshot>();
  const edits = new Map<string, StoredRegions>();

  for (const row of sessionRows) {
    switch (kindOf(row.key)) {
      case JOB_KEY:
        job = row as unknown as StoredJob;
        break;
      case EARLIER_KEY:
        earlier = (row as unknown as { jobs: readonly StoredJob[] }).jobs;
        break;
      case INTENT_KEY:
        intent = (row as unknown as { intent: RunIntent }).intent;
        break;
      case DRAFT_KEY:
        draft = row as unknown as IntakeDraft;
        break;
      case VIEW_KEY:
        view = row as unknown as StoredView;
        break;
      case "snap":
        snapshots.set(docIdOf(row.key), row as unknown as StoredSnapshot);
        break;
      case "edits":
        edits.set(
          docIdOf(row.key),
          (row as unknown as { regions: StoredRegions }).regions,
        );
        break;
      default:
        break;
    }
  }

  const bodies: StoredBody[] = [];
  let marks: StoredMarks | null = null;
  let manual: ReadonlyArray<readonly [string, Place]> = [];

  for (const row of resultRows) {
    switch (kindOf(row.key)) {
      case "body":
        bodies.push(row as unknown as StoredBody);
        break;
      case MARKS_KEY:
        marks = row as unknown as StoredMarks;
        break;
      case MANUAL_KEY:
        manual = (row as unknown as { places: ReadonlyArray<readonly [string, Place]> })
          .places;
        break;
      default:
        break;
    }
  }

  const current = <V>(map: ReadonlyMap<string, V>, shelvedSide: boolean) =>
    new Map([...map].filter(([docId]) => shelvedIds.has(docId) === shelvedSide));
  const freshBodies = bodies.filter((body) => !stale.has(body.docId));

  return {
    documents,
    cards,
    job,
    earlier,
    intent,
    draft,
    view,
    snapshots: current(snapshots, false),
    edits: current(edits, false),
    bodies: freshBodies.filter((body) => !shelvedIds.has(body.docId)),
    marks,
    manual,
    stale: [...stale],
    shelfStale,
    previous:
      shelfRow === undefined || shelfStale
        ? null
        : {
            shelf: shelfRow,
            documents: shelvedDocuments,
            cards: shelvedCards,
            snapshots: current(snapshots, true),
            edits: current(edits, true),
            bodies: freshBodies.filter((body) => shelvedIds.has(body.docId)),
          },
  };
}

function insertedLength(sum: number, change: TextChange): number {
  return sum + change.insert.length;
}
