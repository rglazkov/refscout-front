"use client";

import {
  type BufferItem,
  type DocContent,
  type ModuleId,
  moduleIds,
  resultKey,
  upgradeStoredOptions,
} from "@/lib/domain";
import {
  dropShelf,
  hydrate,
  indexedDbDocuments,
  seedDocuments,
  sweep,
  type StoredBody,
} from "@/lib/storage";
import { restoreEdits, restoreSnapshot, installAdapter } from "@/lib/docs";
import { restoreManualPlaces } from "@/lib/anchor";
import { useBufferStore, useIntakeDraftStore, useJobStore, useUiStore } from "@/stores";

import { holdPrevious } from "./previous";

/**
 * Putting the work back where it was.
 *
 * There is one way in and this is it. It makes no difference what the return
 * was - a reload, a tab the browser restored, the way back from an external
 * sign-in page, the way back from the payment provider - all of them are the
 * same start, and all of them find the buffer, the ticks, the plan, the draft,
 * the intention behind the run and the findings already received. The address
 * bar holds none of it: what is read is the database, never the link.
 */

/** The bodies that came out of storage, given to the poll as it starts. */
let bodies: readonly StoredBody[] = [];

export function restoredBodies(): readonly StoredBody[] {
  return bodies;
}

/** Replaces them, when the previous check is opened and its bodies come back. */
export function setRestoredBodies(next: readonly StoredBody[]): void {
  bodies = next;
}

/** Once per tab: a second run would put a stale copy over live work. */
let done: Promise<void> | null = null;

export function restoreSession(): Promise<void> {
  done ??= run();
  return done;
}

async function run(): Promise<void> {
  installAdapter(indexedDbDocuments);

  const restored = await hydrate();

  const contents = new Map<
    string,
    {
      readonly content: DocContent;
      readonly head: { revision: number; seq: number; chars: number; entries: number };
    }
  >();
  for (const document of restored.documents) {
    contents.set(document.docId, { content: document.content, head: document.head });
  }
  const shelvedContents = new Map<
    string,
    {
      readonly content: DocContent;
      readonly head: { revision: number; seq: number; chars: number; entries: number };
    }
  >();
  for (const document of restored.previous?.documents ?? []) {
    shelvedContents.set(document.docId, {
      content: document.content,
      head: document.head,
    });
  }
  seedDocuments(contents, shelvedContents);

  // What nobody has touched inside the keeping period goes now, before any of
  // it is drawn: a card removed a moment after it appeared reads as a fault.
  // A previous check past the period goes whole, its mark with it.
  void sweep(restored.stale, moduleIds);
  if (restored.shelfStale) void dropShelf([], moduleIds);

  const previous = restored.previous;
  holdPrevious(
    previous === null
      ? null
      : {
          shelf: previous.shelf,
          cards: previous.cards
            .filter(
              (item): item is BufferItem => item !== null && typeof item === "object",
            )
            .map(upgrade)
            .map(settle),
          snapshots: new Map(
            [...previous.snapshots].map(([docId, snapshot]) => [
              docId,
              {
                textSha256: snapshot.textSha256,
                ...(snapshot.docSha256 === undefined
                  ? {}
                  : { docSha256: snapshot.docSha256 }),
                cpLength: snapshot.cpLength,
                astral:
                  snapshot.astral === null ? null : Uint32Array.from(snapshot.astral),
              },
            ]),
          ),
          edits: previous.edits,
          bodies: previous.bodies,
        },
  );

  const items = restored.cards.filter(
    (item): item is BufferItem => item !== null && typeof item === "object",
  );
  useBufferStore.setState({ items: items.map(upgrade).map(settle) });

  for (const [docId, snapshot] of restored.snapshots) {
    restoreSnapshot(docId, {
      textSha256: snapshot.textSha256,
      ...(snapshot.docSha256 === undefined ? {} : { docSha256: snapshot.docSha256 }),
      cpLength: snapshot.cpLength,
      astral: snapshot.astral === null ? null : Uint32Array.from(snapshot.astral),
    });
  }
  for (const [docId, regions] of restored.edits) restoreEdits(docId, regions);
  restoreManualPlaces(restored.manual);

  if (restored.draft !== null) {
    useIntakeDraftStore.setState({ draft: restored.draft });
  }
  if (restored.view !== null) {
    useUiStore.setState({ docListCollapsed: restored.view.docListCollapsed });
  }

  useJobStore.setState({
    job: restored.job,
    earlier: restored.earlier,
    intent: restored.intent,
    fixed: restored.marks?.fixed ?? {},
    ignored: restored.marks?.ignored ?? {},
    accepted: restored.marks?.accepted ?? {},
  });

  bodies = restored.bodies;
}

/**
 * A card written by an earlier build, in the shape this one reads. The settings
 * on it are choices the person made, so they are carried across a change in
 * their shape rather than reset to the defaults.
 */
function upgrade(item: BufferItem): BufferItem {
  return { ...item, options: upgradeStoredOptions(item.options) };
}

/**
 * A card that was in the middle of being read when the tab went away.
 *
 * The worker died with the tab and the handle to the file went with it - a
 * `File` is a reference to the disk, and the browser does not hand references
 * across a reload. So the card says the file could not be read, which is what
 * happened, and offers the ways out that state already has: another file, or
 * the text typed in. A card left spinning for a worker that will never answer
 * would be the alternative.
 */
function settle(item: BufferItem): BufferItem {
  if (item.extract.state !== "reading" && item.extract.state !== "extracting") {
    return item;
  }
  return {
    ...item,
    extract: { ...item.extract, state: "failed", errorCode: "FILE_UNREADABLE" },
  };
}

/**
 * The key a body is held in the job cache under. The attempt is part of it: a
 * retry can answer at the address the attempt before it had, and what is there
 * then is another result.
 */
export function bodyCacheKey(
  jobId: string,
  docId: string,
  module: ModuleId,
  ref: string,
  attempt: number,
): readonly unknown[] {
  return ["job-result", jobId, docId, module, ref, attempt];
}

export { resultKey };
