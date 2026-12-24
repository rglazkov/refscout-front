"use client";

import { create } from "zustand";

import type { ReportedFinding, ReportedReference } from "@/lib/telemetry";

/**
 * Whether the report form is open, and what it was opened about.
 *
 * It is a store rather than a piece of state inside the footer because the form
 * is reachable from three places that do not contain one another: the footer of
 * every page, every state of an error the product can end up in, and a key
 * combination that works wherever the person happens to be. A control that
 * lifts its own state would give each of those its own copy of the form, and
 * two of them could be open at once.
 *
 * The identifier of the request comes with the request to open. A failed check
 * knows which one it was, and that identifier is the whole reason support can
 * find the case in the logs afterwards - so it travels from the message that
 * offered the report rather than being asked of the person.
 */
export type ReportState = {
  readonly open: boolean;
  readonly requestId: string | null;
  /**
   * The finding the form was opened on, when somebody pressed "This result is
   * wrong" under one. It travels from the button for the same reason the
   * request does: the person is pointing at it, and asking them to describe
   * which finding they mean would be asking for what we already hold.
   */
  readonly finding: ReportedFinding | null;
  /** The bibliography entry the disputed result is about, as the check named it. */
  readonly reference: ReportedReference | null;
  readonly openReport: (
    requestId?: string,
    finding?: ReportedFinding,
    reference?: ReportedReference,
  ) => void;
  readonly closeReport: () => void;
};

export const useReportStore = create<ReportState>()((set) => ({
  open: false,
  requestId: null,
  finding: null,
  reference: null,
  openReport: (requestId, finding, reference) =>
    set({
      open: true,
      requestId: requestId ?? null,
      finding: finding ?? null,
      reference: reference ?? null,
    }),
  closeReport: () =>
    set({ open: false, requestId: null, finding: null, reference: null }),
}));
