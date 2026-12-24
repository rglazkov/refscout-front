"use client";

import { checkOf } from "@/features/checks";
import { type BufferItem, type Issue, type ModuleId } from "@/lib/domain";

import { EvidenceList } from "./evidence";

/**
 * What connecting a module to this interface consists of: its codes and
 * wordings in the dictionary, and its record in `lib/checks`. Nothing else - no
 * branch in the results screen, none in the counters, none in the list inside a
 * card. The record names a renderer of a finding's facts when the module has
 * one of its own; a module without one is drawn by the shared renderer below.
 *
 * All four draw their facts with the shared renderer today, and that is the
 * claim rather than an oversight: the facts they answer with are the kinds the
 * contract defines, so the shared renderer draws them without knowing whose
 * they are.
 */
export function IssueDetails({
  module,
  issue,
}: {
  readonly module: ModuleId;
  readonly issue: Issue;
}) {
  const Renderer = checkOf(module)?.Details;
  return Renderer === undefined ? (
    <EvidenceList facts={issue.evidence} />
  ) : (
    <Renderer issue={issue} />
  );
}

/**
 * The settings a check ran with, on its card, for a check whose result reads
 * differently depending on them. The record says whether a check has such a
 * line; the others have nothing to say here.
 */
export function RanWith({
  module,
  item,
}: {
  readonly module: ModuleId;
  readonly item: BufferItem;
}) {
  const Renderer = checkOf(module)?.RanWith;
  return Renderer === undefined ? null : <Renderer item={item} />;
}
