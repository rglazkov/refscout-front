"use client";

import * as React from "react";

import { editedSinceSent } from "@/lib/docs";
import { type BufferItem, type Job, type JobStatus } from "@/lib/domain";
import { type JobHandle } from "@/stores";

import { allMatched } from "./all-matched";

export type Matched = {
  /** How many references match, when all of them do. */
  readonly count: number | null;
  /**
   * Whether this result is new to the person, asked once: the second question
   * about the same result is answered no.
   */
  readonly claimFresh: () => boolean;
};

/**
 * Whether every reference of the check on screen matches the records.
 *
 * A result is new when this tab saw its references being checked. A result read
 * back after a reload, or opened again as the previous check, arrives finished,
 * so nothing has to be stored to know that it was already celebrated.
 */
export function useAllMatched({
  handle,
  latest,
  job,
  items,
}: {
  readonly handle: JobHandle | null;
  readonly latest: JobStatus | null;
  readonly job: Job | null;
  readonly items: readonly BufferItem[];
}): Matched {
  const all = React.useMemo(() => allMatched(job), [job]);
  // A text corrected after it was sent is not the text the answer is about.
  const edited =
    all !== null &&
    (job?.status.documents ?? []).some((document) => {
      const item = items.find((candidate) => candidate.id === document.docId);
      return (
        item !== undefined &&
        editedSinceSent(item.id, document.textSha256, item.extract.sha256)
      );
    });
  const count = edited ? null : all;

  /** The job that was sent and has not answered a poll yet. */
  const sent = React.useRef<string | null>(null);
  /** Whether references were seen being checked since the last celebration. */
  const seen = React.useRef(false);

  React.useEffect(() => {
    if (handle === null) {
      sent.current = null;
      seen.current = false;
      return;
    }
    if (latest === null) {
      sent.current = handle.jobId;
      return;
    }
    // A short check can be over by the first poll, so what was sent from here
    // counts as seen. Checks added later without BibCheck do not: they bring
    // nothing new about the references.
    const fresh = sent.current === latest.id;
    sent.current = null;
    if (
      latest.documents.some(({ modules: { bibcheck } }) =>
        bibcheck === undefined
          ? false
          : fresh ||
            bibcheck.state === "queued" ||
            bibcheck.state === "running" ||
            bibcheck.again !== undefined,
      )
    ) {
      seen.current = true;
    }
  }, [handle, latest]);

  const claimFresh = React.useCallback(() => {
    const fresh = seen.current;
    seen.current = false;
    return fresh;
  }, []);

  return { count, claimFresh };
}
