"use client";

import * as React from "react";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";

import { ApiError, retryModule } from "@/lib/api";
import {
  type JobStatus,
  type ModuleId,
  type ModuleStatus,
  type Params,
  resultKey,
} from "@/lib/domain";
import { type JobHandle, useJobStore } from "@/stores";

import { foldStatus, moduleOf, withModule } from "./rerun";
import { askAbout } from "./use-job";

/** What is asked for: a whole check, or one entry of its bibliography. */
export type RecheckRequest = {
  readonly docId: string;
  readonly module: ModuleId;
  readonly referenceId?: string;
};

/**
 * The job that ran this check on this document: the latest one that names it.
 * The request goes to that job, under that job's own token.
 */
function ownerOf(docId: string, module: ModuleId): JobHandle | null {
  const { job, earlier } = useJobStore.getState();
  return (
    [...earlier, ...(job === null ? [] : [job])]
      .reverse()
      .find((entry) => moduleOf(entry.status, docId, module) !== undefined) ?? job
  );
}

/** The state of a job as the screen has it, and the one place it is written. */
function statusOf(queries: QueryClient, owner: JobHandle): JobStatus | undefined {
  return queries.getQueryData<JobStatus>(["job", owner.jobId]) ?? owner.status;
}

function commit(queries: QueryClient, status: JobStatus): void {
  queries.setQueryData(["job", status.id], status);
  useJobStore.getState().setJobStatus(status);
}

/**
 * How many runs the server says a check allows. The refusal carries the number
 * and nothing else, so the number is read whatever it is called.
 */
export function attemptsIn(params: Params | undefined): number | undefined {
  return Object.values(params ?? {}).find(
    (value): value is number => typeof value === "number",
  );
}

/**
 * Runs a check again inside the job that ran it: one that failed, or a finished
 * one that left something open. The text is not sent again and no new job is
 * made.
 *
 * One request per check at a time. A second press while the first is on its way
 * is the same wish, and while the check is running the server would answer it
 * with a refusal.
 */
export function useRecheck(): (request: RecheckRequest) => void {
  const queries = useQueryClient();
  return React.useCallback(
    (request) => {
      void recheck(queries, request);
    },
    [queries],
  );
}

async function recheck(queries: QueryClient, request: RecheckRequest): Promise<void> {
  const { docId, module, referenceId } = request;
  const store = useJobStore.getState();
  const owner = ownerOf(docId, module);
  if (owner === null) return;
  if (store.rechecks[resultKey(docId, module)]?.state === "asking") return;
  if (moduleOf(statusOf(queries, owner), docId, module)?.again !== undefined) return;

  const pressed = referenceId === undefined ? {} : { referenceId };
  store.setRecheck(docId, module, { state: "asking", ...pressed });

  try {
    // Named down to the document. Left out, it would mean every document where
    // the check has something to run.
    const next = await retryModule(
      owner.jobId,
      module,
      owner.jobToken,
      [docId],
      referenceId === undefined ? undefined : [referenceId],
    );
    // A poll that left before the request describes the check as finished, and
    // arriving after this it would call the run off on screen.
    await queries.cancelQueries({ queryKey: ["job", owner.jobId] });
    const folded = foldStatus(statusOf(queries, owner), next);
    commit(
      queries,
      referenceId === undefined
        ? folded
        : withModule(folded, docId, module, (state) =>
            state.again === undefined
              ? state
              : { ...state, again: { ...state.again, referenceId } },
          ),
    );
    store.setRecheck(docId, module, null);
  } catch (error) {
    const code = error instanceof ApiError ? error.failure.code : "NETWORK_FAILED";
    const params = error instanceof ApiError ? error.failure.params : undefined;

    if (code === "RETRY_LIMIT_REACHED") {
      // Written on the check itself rather than beside it: it is as true after
      // a reload as it is now.
      const attempts = attemptsIn(params);
      const status = statusOf(queries, owner);
      if (status !== undefined) {
        commit(
          queries,
          withModule(status, docId, module, (state) => ({
            ...state,
            spent: attempts === undefined ? {} : { attempts },
          })),
        );
      }
      store.setRecheck(docId, module, null);
      return;
    }

    if (code === "MODULE_NOT_RETRYABLE" && (await movedOn(queries, owner, request))) {
      store.setRecheck(docId, module, null);
      return;
    }
    store.setRecheck(docId, module, { state: "refused", code, ...pressed });
  }
}

/**
 * Whether the server is already past the state on screen. "Nothing to run"
 * is also what it answers when the run was started by a request whose answer
 * was lost, and then the run is the thing to show rather than the refusal.
 */
async function movedOn(
  queries: QueryClient,
  owner: JobHandle,
  { docId, module }: RecheckRequest,
): Promise<boolean> {
  const before = moduleOf(statusOf(queries, owner), docId, module);
  let status: JobStatus;
  try {
    status = await askAbout(queries, owner);
  } catch {
    return false;
  }
  const after: ModuleStatus | undefined = moduleOf(status, docId, module);
  if (after?.again === undefined && after?.state === before?.state) return false;
  commit(queries, status);
  return true;
}
