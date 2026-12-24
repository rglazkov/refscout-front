"use client";

import { castDraft } from "immer";
import { create } from "zustand";
import { immer } from "zustand/middleware/immer";

import { type JobStatus, type ModuleId, type RunIntent, resultKey } from "@/lib/domain";

/**
 * The run: the intention behind it, the job it created, and the marks the
 * person puts on findings.
 *
 * The idempotency key lives here and nowhere else. Written inside the request
 * function, every retry would mint a new one - the protection would vanish
 * exactly where it exists to work. Written into a `useRef`, it would be
 * unmounted along with the component when the screen turns to progress.
 */
export type JobHandle = {
  readonly jobId: string;
  readonly jobToken: string;
  readonly status?: JobStatus;
};

export type JobState = {
  readonly intent: RunIntent | null;
  /** The latest job: the one a run under way belongs to. */
  readonly job: JobHandle | null;
  /**
   * The jobs that came before the latest one on the same results, oldest
   * first. Checks added from the results are a job of their own, and the
   * findings of every job stay on screen together: adding a check must never
   * cost the person the findings they already have.
   */
  readonly earlier: readonly JobHandle[];
  /**
   * Findings the person has dealt with, keyed by document, module and finding.
   * It only marks a finding as read; it never touches the text, and it never
   * travels to the server.
   */
  readonly fixed: Marks;
  /**
   * Findings the person has turned down, keyed the same way. It is the other
   * half of a pair: "fixed" says "I have dealt with this", "ignored" says "the
   * check is right and I do not want it". Two different sentences, so two
   * marks - and they exclude each other, because a finding cannot be both.
   */
  readonly ignored: Marks;
  /**
   * The sources accepted for a claim, keyed by document, finding and candidate.
   * It is the same kind of mark as `fixed`: a note the person makes while
   * reading, kept in the browser, and it never travels to the server. What it
   * is for is the bibliography assembled at the end of the Cite overlay.
   */
  readonly accepted: Marks;
  /**
   * Checks somebody has asked to run again, by document and check: the request
   * that is on its way, or the refusal that came back. Once the server has
   * taken a request the job's own state carries it, so this holds only the two
   * moments that state cannot, and it lives as long as the tab does.
   */
  readonly rechecks: Readonly<Record<string, Recheck>>;
  readonly setRecheck: (docId: string, module: ModuleId, recheck: Recheck | null) => void;
  readonly beginIntent: (key: string, payloadHash: string) => RunIntent;
  readonly setInflight: (inflight: boolean) => void;
  readonly clearIntent: () => void;
  /** Makes this the latest job; the one it replaces joins `earlier`. */
  readonly setJob: (job: JobHandle) => void;
  /** Stores a polled state on whichever job it belongs to. */
  readonly setJobStatus: (status: JobStatus) => void;
  readonly clearJob: () => void;
  /**
   * Leaves the latest job and returns to the results of the one before it: a
   * run of added checks that was cancelled, or that failed as a whole, goes
   * and the findings that were already here stay.
   */
  readonly dropLatest: () => void;
  readonly toggleFixed: (docId: string, module: ModuleId, issueId: string) => void;
  readonly toggleIgnored: (docId: string, module: ModuleId, issueId: string) => void;
  readonly toggleAccepted: (docId: string, issueId: string, candidateId: string) => void;
  readonly reset: () => void;
};

export type Recheck = {
  readonly state: "asking" | "refused";
  /** The entry the button was pressed on; absent for the card's own button. */
  readonly referenceId?: string;
  /** Why it was refused, as the server or the network named it. */
  readonly code?: string;
};

/**
 * A set of marks, written as a record rather than as an array or a `Set`. Every
 * row of a long list asks whether it is marked, and over an array that question
 * is a scan: on a dissertation's findings the screen then does the work of the
 * whole list once per row. A `Set` answers as fast and does not survive being
 * written to storage, which these marks have to do.
 */
export type Marks = Readonly<Record<string, true>>;

/** With the key removed rather than set to false: absent means unmarked. */
function toggle(marks: Record<string, true>, key: string): void {
  if (marks[key] === true) delete marks[key];
  else marks[key] = true;
}

export function fixedKey(docId: string, module: ModuleId, issueId: string): string {
  return `${docId}:${module}:${issueId}`;
}

/** Cite is the only module with candidates, so its name is not part of the key. */
export function acceptedKey(docId: string, issueId: string, candidateId: string): string {
  return `${docId}:${issueId}:${candidateId}`;
}

export const useJobStore = create<JobState>()(
  immer((set, get) => ({
    intent: null,
    job: null,
    earlier: [],
    fixed: {},
    ignored: {},
    accepted: {},
    rechecks: {},

    setRecheck: (docId, module, recheck) =>
      set((state) => {
        const key = resultKey(docId, module);
        if (recheck === null) delete state.rechecks[key];
        else state.rechecks[key] = recheck;
      }),

    /**
     * One key per press of the button. A press whose payload hash matches the
     * standing intention is the same intention and keeps its key; a different
     * hash is a different intention and must get a new one.
     */
    beginIntent: (key, payloadHash) => {
      const standing = get().intent;
      if (standing !== null && standing.payloadHash === payloadHash) {
        set((state) => {
          if (state.intent !== null) state.intent.inflight = true;
        });
        return { ...standing, inflight: true };
      }
      const intent: RunIntent = { key, payloadHash, inflight: true };
      set((state) => {
        state.intent = intent;
      });
      return intent;
    },

    setInflight: (inflight) =>
      set((state) => {
        if (state.intent !== null) state.intent.inflight = inflight;
      }),

    /** Only a created job clears the intention: until then we do not know it arrived. */
    clearIntent: () =>
      set((state) => {
        state.intent = null;
      }),

    setJob: (job) =>
      set((state) => {
        // The same job set again - a restored handle, a repeated answer - is not
        // a second job, and putting it into `earlier` would show its findings
        // twice.
        if (state.job !== null && state.job.jobId !== job.jobId) {
          state.earlier.push(state.job);
        }
        state.job = castDraft(job);
      }),

    setJobStatus: (status) =>
      set((state) => {
        const index = state.earlier.findIndex((handle) => handle.jobId === status.id);
        const handle = state.earlier[index];
        if (handle !== undefined && state.job?.jobId !== status.id) {
          state.earlier[index] = castDraft({ ...handle, status });
          return;
        }
        if (state.job !== null) {
          state.job = castDraft({ ...state.job, status });
        }
      }),

    clearJob: () =>
      set((state) => {
        state.job = null;
      }),

    dropLatest: () =>
      set((state) => {
        state.job = state.earlier.pop() ?? null;
        state.intent = null;
      }),

    toggleFixed: (docId, module, issueId) =>
      set((state) => {
        const key = fixedKey(docId, module, issueId);
        toggle(state.fixed, key);
        // The other mark goes: a finding is either dealt with or turned down,
        // and a row wearing both marks says nothing.
        delete state.ignored[key];
      }),

    toggleIgnored: (docId, module, issueId) =>
      set((state) => {
        const key = fixedKey(docId, module, issueId);
        toggle(state.ignored, key);
        delete state.fixed[key];
      }),

    toggleAccepted: (docId, issueId, candidateId) =>
      set((state) => {
        toggle(state.accepted, acceptedKey(docId, issueId, candidateId));
      }),

    reset: () =>
      set((state) => {
        state.intent = null;
        state.job = null;
        state.earlier = [];
        state.fixed = {};
        state.ignored = {};
        state.accepted = {};
        state.rechecks = {};
      }),
  })),
);
