"use client";

import { create } from "zustand";

/**
 * What the first screen says about the previous check: when it was set aside
 * and the names of its documents. The check itself - its texts, its results,
 * its marks - is kept by `lib/boot`, out of any store, because a store's state
 * reaches the serialised state and the error report and a manuscript must not.
 */
export type PreviousCheck = {
  readonly at: number;
  readonly names: readonly string[];
};

export type PreviousState = {
  readonly previous: PreviousCheck | null;
  readonly setPrevious: (previous: PreviousCheck | null) => void;
};

export const usePreviousStore = create<PreviousState>()((set) => ({
  previous: null,
  setPrevious: (previous) => set({ previous }),
}));
