"use client";

import { create } from "zustand";
import { immer } from "zustand/middleware/immer";

import { type ModuleId } from "@/lib/domain";

import { type Marks } from "./job";

/**
 * The positions of the segment over a list of findings. `verified` is offered
 * on a card that lists checked bibliography entries.
 */
export type LevelFilter = "all" | "critical" | "warning" | "verified";

/**
 * What the filters over one card's list have chosen. A level, and the codes
 * chosen in the type chips - none chosen means every type.
 */
export type FindingFilter = {
  readonly level: LevelFilter;
  readonly codes: readonly string[];
};

export const NO_FILTER: FindingFilter = { level: "all", codes: [] };

/**
 * What the working area is showing. Two of the tools do not start from a
 * document in the buffer - one takes a query, the other a pair of versions - so
 * each is a mode of this one screen rather than a page of its own. The buffer is
 * untouched by the switch: a mode changes what the area holds and never what is
 * in it.
 */
export type WorkspaceMode = "buffer" | "scout" | "diff";

/**
 * Which text the overlay is showing, and which finding it should open on.
 *
 * There is no read-only mode here. Every text in the product is editable from
 * the moment it is open, before a check and after one: correcting a manuscript
 * in the light of what a check said is the work, not a special mode with an
 * entrance of its own. The one thing that only draws is the markdown preview,
 * and that is a view of a document rather than the document.
 */
export type OverlayTarget = {
  readonly docId: string;
  /**
   * The place to open at, as a finding, its module and which of its places -
   * set when the overlay is opened from a row of results. It is what makes
   * "show me this in the text" one step rather than a journey: the text opens
   * scrolled to the line, with that finding selected in the list beside it.
   */
  readonly focus?: string;
  /**
   * A stretch of the text to open at when it is not a finding: an entry of a
   * bibliography, opened from its row of results. Offsets in the browser's own
   * units, as the places are.
   */
  readonly at?: { readonly from: number; readonly to: number };
};

/**
 * What is open and what is folded. It belongs to the browser rather than to the
 * server, so it lives in Zustand and not in Query.
 */
export type UiState = {
  readonly mode: WorkspaceMode;
  readonly overlay: OverlayTarget | null;
  /** Last target stays mounted while Radix plays the overlay's exit motion. */
  readonly retainedOverlay: OverlayTarget | null;
  readonly paywallModule: ModuleId | null;
  readonly docListCollapsed: boolean;
  /**
   * The check cards that have been opened on the results screen, by document,
   * and the findings opened inside them. Records rather than arrays: every row
   * of a long list asks whether it is open, and over an array that question is
   * a scan.
   */
  readonly openCards: Marks;
  readonly openIssues: Marks;
  /**
   * The filters over the list of each opened card, by document and check. They
   * change what the list draws and nothing else: the counters, the walk through
   * the findings in the editor and the report all keep the whole result.
   */
  readonly findingFilters: Readonly<Record<string, FindingFilter>>;
  /** The groups of findings opened with "Show all", by card and code. */
  readonly openGroups: Marks;
  readonly setMode: (mode: WorkspaceMode) => void;
  readonly openOverlay: (target: OverlayTarget) => void;
  readonly closeOverlay: () => void;
  readonly openPaywall: (module: ModuleId) => void;
  readonly closePaywall: () => void;
  readonly setDocListCollapsed: (collapsed: boolean) => void;
  readonly toggleCard: (docId: string, module: ModuleId) => void;
  readonly toggleIssue: (key: string) => void;
  readonly setLevelFilter: (card: string, level: LevelFilter) => void;
  readonly toggleTypeFilter: (card: string, code: string) => void;
  readonly openGroup: (card: string, code: string) => void;
};

/** The key a card's filters and groups are kept under: its document and check. */
export function cardKey(docId: string, module: ModuleId): string {
  return `${docId}:${module}`;
}

/** The key one group of a card is kept under. */
export function groupKey(card: string, code: string): string {
  return `${card}:${code}`;
}

export const useUiStore = create<UiState>()(
  immer((set) => ({
    mode: "buffer",
    overlay: null,
    retainedOverlay: null,
    paywallModule: null,
    docListCollapsed: false,
    openCards: {},
    openIssues: {},
    findingFilters: {},
    openGroups: {},

    setMode: (mode) =>
      set((state) => {
        state.mode = mode;
      }),
    openOverlay: (target) =>
      set((state) => {
        state.overlay = target;
        state.retainedOverlay = target;
      }),
    closeOverlay: () =>
      set((state) => {
        state.overlay = null;
      }),
    openPaywall: (module) =>
      set((state) => {
        state.paywallModule = module;
      }),
    closePaywall: () =>
      set((state) => {
        state.paywallModule = null;
      }),
    setDocListCollapsed: (collapsed) =>
      set((state) => {
        state.docListCollapsed = collapsed;
      }),
    toggleCard: (docId, module) =>
      set((state) => {
        const key = cardKey(docId, module);
        if (state.openCards[key] === true) delete state.openCards[key];
        else state.openCards[key] = true;
      }),
    toggleIssue: (key) =>
      set((state) => {
        if (state.openIssues[key] === true) delete state.openIssues[key];
        else state.openIssues[key] = true;
      }),
    setLevelFilter: (card, level) =>
      set((state) => {
        const current = state.findingFilters[card] ?? NO_FILTER;
        state.findingFilters[card] = { level, codes: [...current.codes] };
      }),
    toggleTypeFilter: (card, code) =>
      set((state) => {
        const current = state.findingFilters[card] ?? NO_FILTER;
        const codes = current.codes.includes(code)
          ? current.codes.filter((chosen) => chosen !== code)
          : [...current.codes, code];
        state.findingFilters[card] = { level: current.level, codes };
      }),
    openGroup: (card, code) =>
      set((state) => {
        state.openGroups[groupKey(card, code)] = true;
      }),
  })),
);
