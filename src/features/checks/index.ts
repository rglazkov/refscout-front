import type * as React from "react";

import { BibcheckSettings } from "@/features/buffer/settings/bibcheck";
import { CiteSettings } from "@/features/buffer/settings/cite";
import { GlossarySettings } from "@/features/buffer/settings/glossary";
import { PresubmitSettings } from "@/features/buffer/settings/presubmit";
import { PresubmitPlanLine } from "@/features/plan/lines/presubmit";
import { PresubmitRanWith } from "@/features/results/modules/presubmit";
import { type CheckRecord, checkRecords } from "@/lib/checks";
import { type BufferItem, type Issue, type ModuleId } from "@/lib/domain";

/**
 * The records of `lib/checks` with the screen parts each one names: the
 * document's card, the plan and the results read the checks from here.
 *
 * The parts are imported rather than loaded on demand. A part loaded on demand
 * is drawn a moment after the screen around it, and a line that arrives on a
 * result card while the card is opening changes its height in mid-flight.
 */
export type CheckParts = {
  /** Its panel in the settings on the document's card. */
  readonly Settings: React.ComponentType<{ readonly item: BufferItem }>;
  /** A line of its own in the document's plan, for a check that has one. */
  readonly PlanLine?: React.ComponentType<{ readonly item: BufferItem }>;
  /** The settings it ran with, on its result card, for a check whose result depends on them. */
  readonly RanWith?: React.ComponentType<{ readonly item: BufferItem }>;
  /** Its own renderer of a finding's facts; without one, the shared renderer draws them. */
  readonly Details?: React.ComponentType<{ readonly issue: Issue }>;
};

export type CheckEntry = CheckRecord & CheckParts;

const parts: Readonly<Record<ModuleId, CheckParts>> = {
  bibcheck: { Settings: BibcheckSettings },
  glossary: { Settings: GlossarySettings },
  presubmit: {
    Settings: PresubmitSettings,
    PlanLine: PresubmitPlanLine,
    RanWith: PresubmitRanWith,
  },
  cite: { Settings: CiteSettings },
};

export const checks: readonly CheckEntry[] = checkRecords.map((record) => ({
  ...record,
  ...parts[record.id],
}));

/** The record of one check, or none for an identifier this build does not know. */
export function checkOf(id: string): CheckEntry | undefined {
  return checks.find((check) => check.id === id);
}

/** The identifiers of the checks, in the order they stand on every screen. */
export function checkIds(): readonly ModuleId[] {
  return checks.map((check) => check.id);
}
