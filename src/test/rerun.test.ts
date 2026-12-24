import { describe, expect, it } from "vitest";

import {
  dropRerun,
  endReruns,
  foldModule,
  foldStatus,
  isUnderWay,
  onlyChecksAgain,
  settleModule,
} from "@/features/job/rerun";
import { type JobStatus, type ModuleStatus } from "@/lib/domain";

/**
 * A finished check running again, as the states that arrive are put over the
 * one on screen. The result that stands must never go away until the new one
 * has come, whatever order the server's answers take.
 */
const none = { critical: 0, warning: 0, info: 0 };
const first: ModuleStatus = {
  state: "ok",
  attempt: 1,
  score: 62,
  counts: { critical: 1, warning: 2, info: 0 },
  resultRef: "/r",
};
const running: ModuleStatus = { state: "running", attempt: 2, score: null, counts: none };
const second: ModuleStatus = {
  ...first,
  attempt: 2,
  score: 80,
  counts: { critical: 1, warning: 0, info: 0 },
};

function job(module: ModuleStatus, state: JobStatus["state"] = "running"): JobStatus {
  return {
    id: "job",
    createdAt: "2026-12-23T10:00:00Z",
    state,
    stages: [],
    documents: [
      {
        docId: "doc",
        name: "refs.bib",
        role: "bibliography",
        textSha256: "0",
        cpLength: 1,
        modules: { bibcheck: module },
      },
    ],
  };
}
const moduleIn = (status: JobStatus) => status.documents[0]?.modules.bibcheck;

describe("a finished check that runs again", () => {
  it("keeps its score, its counters and its address while it runs", () => {
    for (const state of ["queued", "running"] as const) {
      const shown = foldModule(first, { ...running, state });
      expect(shown).toEqual({ ...first, again: { state: "running" } });
    }
  });

  it("holds the new result beside the old one until its body is here", () => {
    const landed = foldModule(foldModule(first, running), second);
    expect(landed).toEqual({ ...first, again: { state: "landed", next: second } });
    expect(settleModule(landed)).toEqual(second);
  });

  it("knows a new attempt at the same address from the old one", () => {
    expect(second.resultRef).toBe(first.resultRef);
    expect(foldModule(first, second).again?.state).toBe("landed");
  });

  it("goes back to the standing result when the rerun broke", () => {
    const shown = foldModule(first, running);
    expect(foldModule(shown, first)).toEqual(first);
    expect(
      foldModule(shown, { ...running, state: "error", errorCode: "MODULE_FAILED" }),
    ).toEqual(first);
    expect(dropRerun(shown)).toEqual(first);
  });

  it("remembers which entry was asked about through every state", () => {
    const asked: ModuleStatus = {
      ...first,
      again: { state: "running", referenceId: "ref_3" },
    };
    expect(foldModule(asked, running).again).toEqual({
      state: "running",
      referenceId: "ref_3",
    });
    expect(foldModule(asked, second).again?.referenceId).toBe("ref_3");
  });

  it("remembers that every run is spent", () => {
    const spent: ModuleStatus = { ...first, spent: { attempts: 10 } };
    expect(foldModule(spent, first)).toEqual(spent);
  });

  it("replaces a check that failed, which has no result to keep", () => {
    const failed: ModuleStatus = {
      ...first,
      state: "error",
      errorCode: "MODULE_FAILED",
    };
    expect(foldModule(failed, running)).toEqual(running);
    expect(foldModule(undefined, running)).toEqual(running);
  });
});

describe("a job whose finished check runs again", () => {
  it("is asked about, and is not a run in progress for the person", () => {
    const shown = foldStatus(job(first, "finished"), job(running));
    expect(isUnderWay(shown)).toBe(true);
    expect(onlyChecksAgain(shown)).toBe(true);
    expect(onlyChecksAgain(job(running))).toBe(false);
    expect(onlyChecksAgain(job(first, "finished"))).toBe(false);
  });

  it("is asked about even when the server calls the job finished", () => {
    expect(isUnderWay(foldStatus(job(first, "finished"), job(running, "finished")))).toBe(
      true,
    );
  });

  it("reads as finished with its results when the server no longer has it", () => {
    const ended = endReruns(foldStatus(job(first, "finished"), job(running)));
    expect(ended.state).toBe("finished");
    expect(moduleIn(ended)).toEqual(first);
  });

  it("is the same object when an answer changes nothing", () => {
    const next = job(first, "finished");
    expect(foldStatus(job(first, "finished"), next)).toBe(next);
  });
});
