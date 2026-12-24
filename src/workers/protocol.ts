import { type SourceFormat } from "@/lib/domain";
import { type ParseFailureData } from "@/lib/parse/failure";
import { type ParseProgress } from "@/lib/parse/types";

/**
 * The one envelope every worker in the product speaks in. It is written before
 * the first parser rather than after: workers that grow their own message
 * shapes have to be debugged, cancelled and timed out one at a time, and by
 * then there are four of them.
 *
 * Nothing here is specific to parsing. `payload` is whatever the worker on the
 * other side was built to take, and the client above turns the replies into a
 * promise and a stream of progress, so no caller ever writes `postMessage`.
 */
export type WorkerCall<T extends string = string, P = unknown> = {
  readonly id: string;
  readonly type: T;
  readonly payload: P;
};

export type WorkerReply<R = unknown> =
  /**
   * Sent once, by the worker, when its module has finished evaluating and its
   * listener is attached. Nothing is sent to a worker before it arrives.
   *
   * This is not ceremony. A worker's inbox holds messages only until its script
   * *starts*; a bundler that registers the entry module a microtask later
   * leaves a window in which a message is delivered to a worker that has no
   * listener yet, and it is dropped in silence. The parse then never finishes
   * and never fails - the person watches a progress bar until a timeout they
   * did nothing to deserve. Chromium happened to win that race and Firefox lost
   * it, which is the worst way for a defect like this to behave.
   */
  | { readonly id: string; readonly type: "ready" }
  | { readonly id: string; readonly type: "progress"; readonly payload: ParseProgress }
  | { readonly id: string; readonly type: "done"; readonly payload: R }
  | { readonly id: string; readonly type: "failed"; readonly payload: ParseFailureData };

/** What a worker sends the moment it can be spoken to. */
export const readyReply: WorkerReply<never> = { id: "", type: "ready" };

/**
 * The names of the calls a document worker answers. Five, because the ways out
 * of a format belong with the way in: a Word file is read and written by the
 * same libraries, and a bibliography is read for its places, read again for its
 * fields and set in a citation style by one library. A second worker for either way out would ship it
 * twice.
 */
export const parseCall = "parse" as const;

/**
 * Reading the structure of a text that has one - the entries of a bibliography
 * and what is wrong with them - over a text that is already here. It is a call
 * of its own because an edit changes the answer and there is no file to parse
 * again by then.
 */
export const readCall = "read" as const;

/** Writing a Word file back out of the markdown it became. */
export const assembleCall = "assemble" as const;

/**
 * Reading a bibliography closely enough to write it out in another
 * bibliographic format. It is not `read`: that one stops at where the entries
 * are, which is what a card and a highlight need, while this one wants what is
 * inside them, which is what a conversion needs. Both are here because both are
 * citation-js, and it arrives once.
 */
export const citationsCall = "citations" as const;

export type CitationsRequest = { readonly text: string };

/**
 * Setting a bibliography in a citation style, or writing its entries out as
 * CSL-JSON. It is the same worker again because it is the same library: the
 * entries are read by citation-js, which is already here, and only the style
 * engine arrives with the call.
 */
export const bibliographyCall = "bibliography" as const;

/**
 * Putting a LaTeX project back together out of its archive: the main file with
 * its inclusions written in, and the bibliographies it names. It is here because
 * opening a stranger's zip belongs in the box the other containers are opened in.
 */
export const projectCall = "project" as const;

export type ProjectRequest = { readonly bytes: Uint8Array };

export type ReadRequest = {
  readonly text: string;
  readonly format: SourceFormat;
};

export type AssembleRequest = { readonly text: string };

export const compressCall = "compress" as const;

/** The name of the call the comparison worker answers. */
export const diffCall = "diff" as const;

/**
 * The name of the call the report writer answers. It has a worker of its own
 * because what it carries is its own: a PDF writer and four whole faces, which
 * nobody who has not asked for a report should ever download.
 */
export const reportCall = "report" as const;

/**
 * The name of the call the resolver answers. It has a worker of its own rather
 * than sharing the parsers': it runs after an answer arrives, while the parsers
 * may still be reading the next document a person has dropped, and the two
 * queueing behind one another would leave a person watching a highlight wait
 * for somebody else's PDF.
 */
export const resolveCall = "resolve" as const;
