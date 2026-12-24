import { isTerminal } from "@/lib/api";
import {
  type JobStatus,
  type ModuleId,
  type ModuleStatus,
  moduleIds,
} from "@/lib/domain";

/**
 * A finished check running once more over what it left open.
 *
 * The server knows one state per check, so the moment a rerun starts it reports
 * the check as waiting, with no score and nothing found, and the address of the
 * result it had stops answering. The person is still reading that result. So
 * every state that arrives is folded over the one before it: the result that
 * stands keeps its score, its counters and its address, the rerun is written
 * down beside it, and the new result takes over only when its body is here.
 *
 * Everything here is a function of two states and nothing else, which is what
 * lets the same fold serve a poll, the answer to the request itself and a job
 * read back out of storage in the middle of a rerun.
 */

/** Whether the check is waiting for its turn or working. */
function isMoving(status: ModuleStatus): boolean {
  return status.state === "queued" || status.state === "running";
}

/** Whether two states name one result: the same address and the same attempt. */
function sameResult(left: ModuleStatus, right: ModuleStatus): boolean {
  return left.resultRef === right.resultRef && left.attempt === right.attempt;
}

/** The result that stands, with nothing said about a rerun. */
function standing(status: ModuleStatus): ModuleStatus {
  const { again: _again, ...rest } = status;
  return rest;
}

/** One check: what is on screen, folded with what the server now says. */
export function foldModule(
  shown: ModuleStatus | undefined,
  next: ModuleStatus,
): ModuleStatus {
  // Only a result can stand. A check that failed or had nothing to read shows
  // no findings, so its next state simply replaces it.
  if (shown?.state !== "ok") return next;
  // Which entry was asked about is the client's own knowledge, so it is carried
  // from one state to the next.
  const about =
    shown.again?.referenceId === undefined
      ? {}
      : { referenceId: shown.again.referenceId };
  if (isMoving(next)) {
    return { ...standing(shown), again: { state: "running", ...about } };
  }
  if (next.state === "ok" && sameResult(shown, next)) {
    return shown.spent === undefined ? next : { ...next, spent: shown.spent };
  }
  // A rerun that broke leaves the result it started from in place.
  if (next.state !== "ok" || next.resultRef === undefined) return standing(shown);
  return { ...standing(shown), again: { state: "landed", next, ...about } };
}

function mapModules(
  status: JobStatus,
  change: (docId: string, module: ModuleId, state: ModuleStatus) => ModuleStatus,
): JobStatus {
  let changed = false;
  const documents = status.documents.map((document) => {
    const modules: Partial<Record<ModuleId, ModuleStatus>> = {};
    let touched = false;
    for (const id of moduleIds) {
      const state = document.modules[id];
      if (state === undefined) continue;
      const after = change(document.docId, id, state);
      modules[id] = after;
      if (after !== state) touched = true;
    }
    if (!touched) return document;
    changed = true;
    return { ...document, modules };
  });
  // The same object when nothing moved: what watches a job watches its identity.
  return changed ? { ...status, documents } : status;
}

/** A job's state as it arrives, folded over the one on screen. */
export function foldStatus(shown: JobStatus | undefined, next: JobStatus): JobStatus {
  if (shown === undefined || shown.id !== next.id) return next;
  const before = new Map(shown.documents.map((entry) => [entry.docId, entry.modules]));
  return mapModules(next, (docId, module, state) =>
    foldModule(before.get(docId)?.[module], state),
  );
}

/** What one check of a job is, or nothing when the job does not name it. */
export function moduleOf(
  status: JobStatus | undefined,
  docId: string,
  module: ModuleId,
): ModuleStatus | undefined {
  return status?.documents.find((entry) => entry.docId === docId)?.modules[module];
}

/** The state of one check, changed; the job comes back as it was if it is not in it. */
export function withModule(
  status: JobStatus,
  docId: string,
  module: ModuleId,
  change: (state: ModuleStatus) => ModuleStatus,
): JobStatus {
  return mapModules(status, (at, id, state) =>
    at === docId && id === module ? change(state) : state,
  );
}

/** The new result has arrived and takes the place of the one that stood. */
export function settleModule(state: ModuleStatus): ModuleStatus {
  return state.again?.state === "landed" ? state.again.next : state;
}

/** The rerun is over with nothing new, and the result that stood stays. */
export function dropRerun(state: ModuleStatus): ModuleStatus {
  return state.again === undefined ? state : standing(state);
}

function modulesOf(status: JobStatus): readonly ModuleStatus[] {
  return status.documents.flatMap((document) => Object.values(document.modules));
}

/**
 * Whether the only thing this job is doing is checking finished results again.
 * Such a job is not under way for the person: their results are on screen, and
 * the progress of a whole run would put them behind a bar.
 */
export function onlyChecksAgain(status: JobStatus): boolean {
  const modules = modulesOf(status);
  return (
    modules.some((state) => state.again !== undefined) &&
    !modules.some((state) => isMoving(state))
  );
}

/** Whether the server has more to say about this job. */
export function isUnderWay(status: JobStatus): boolean {
  return (
    !isTerminal(status.state) ||
    modulesOf(status).some((state) => state.again?.state === "running")
  );
}

/**
 * The job with every rerun ended: what is left when the server no longer has
 * the job, so nothing will ever answer them. The results that stood stay, and
 * the job reads as finished once nothing else in it was still working.
 */
export function endReruns(status: JobStatus): JobStatus {
  const ended = mapModules(status, (_docId, _module, state) => dropRerun(state));
  if (ended === status || isTerminal(status.state)) return ended;
  const modules = modulesOf(ended);
  if (modules.some((state) => isMoving(state))) return ended;
  return {
    ...ended,
    state: modules.some((state) => state.state === "error") ? "partial" : "finished",
  };
}
