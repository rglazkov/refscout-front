"use client";

import * as React from "react";

import { type ModuleId, type Place } from "@/lib/domain";

import {
  placesInDocument,
  placesOfIssue,
  placesOfReference,
  placesVersion,
  subscribeToPlaces,
  type PlacedFinding,
} from "./session";

/**
 * How a screen reads the places without knowing where they are kept.
 *
 * The resolver runs when an answer arrives and when the text settles after
 * being edited, neither of which is a render, so what a component subscribes to
 * is a number that changes with every pass. A card that has not changed
 * compares equal to what it drew before and is left alone, which matters here
 * more than usual: a dissertation's results are thousands of rows, and a pass
 * that redrew all of them would be felt.
 */
function useVersion(): number {
  return React.useSyncExternalStore(subscribeToPlaces, placesVersion, () => 0);
}

/**
 * The places of one finding. What is subscribed to here is the finding's own
 * list rather than the number every pass changes: the list stays the same list
 * until something about this finding's places does, so a pass over another
 * check's answer - or one that put this finding where it already was - leaves
 * the row alone. A card of a dissertation holds fifteen hundred of them, and a
 * pass arrives as a message from the resolver, where a redraw is done at once
 * and in one piece.
 */
export function useIssuePlaces(
  docId: string,
  module: ModuleId,
  issueId: string,
): readonly Place[] {
  const read = React.useCallback(
    () => placesOfIssue(docId, module, issueId),
    [docId, module, issueId],
  );
  return React.useSyncExternalStore(subscribeToPlaces, read, noPlaces);
}

/** Where one checked entry of a bibliography is, read the same way as a finding's places. */
export function useReferencePlaces(
  docId: string,
  module: ModuleId,
  referenceId: string,
): readonly Place[] {
  const read = React.useCallback(
    () => placesOfReference(docId, module, referenceId),
    [docId, module, referenceId],
  );
  return React.useSyncExternalStore(subscribeToPlaces, read, noPlaces);
}

const NO_PLACES: readonly Place[] = [];
const noPlaces = (): readonly Place[] => NO_PLACES;

/** Every place that falls in one document, in the order they occur in it. */
export function useDocumentPlaces(docId: string): readonly PlacedFinding[] {
  const version = useVersion();
  return React.useMemo(
    () => placesInDocument(docId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [docId, version],
  );
}
