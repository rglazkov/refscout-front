"use client";

import type { CSSProperties } from "react";
import { type LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";

/**
 * One question with a handful of answers, drawn as one control: a connected
 * group of positions, the chosen one standing out as a whole pill on the tonal
 * fill.
 *
 * The form is the point. A row of separate buttons reads as a row of separate
 * actions - press this one and something happens, press that one and something
 * else does - and which of them is a state has to be worked out from the fills.
 * Set as one group with small inner corners and fully round ends, the positions
 * say at a glance that they belong to one switch and that exactly one of them is
 * on. It is how the light and dark switch in the header is drawn, and it is what
 * a person has already learnt to read by the time they reach any other switch in
 * the product.
 *
 * The look lives in `.segmented` and `.segment` in globals.css, which the theme
 * switch shares: hover lays the state film over a position, a press rounds it
 * fully and lets it widen at its neighbours' expense while the group keeps its
 * width, and choosing a position changes its fill and corners. Height, borders
 * and the group's width stay the same in every state.
 */
export type SegmentedOption<T extends string> = {
  readonly value: T;
  readonly label: string;
  readonly Icon?: LucideIcon;
  /** How many things the position stands for, set after its word as a quantity. */
  readonly count?: number;
  readonly testId?: string;
};

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  compact = false,
  surface = "ground",
  className,
}: {
  /** Names the group for a screen reader: the question the positions answer. */
  readonly label: string;
  readonly value: T;
  readonly options: ReadonlyArray<SegmentedOption<T>>;
  readonly onChange: (value: T) => void;
  /**
   * Narrow screens get the icons alone. The words are still there and still
   * read out - they are taken out of the picture, not out of the control - and
   * they come back at the first breakpoint that has room for them. It is for
   * the switches that share a line with something whose width belongs to the
   * document: a dissertation's own measurement is half a phone wide, and a
   * switch that will not give way pushes it onto a line of its own.
   */
  readonly compact?: boolean;
  /**
   * What the group stands on. The positions that are not chosen take the
   * control fill that steps off that surface; the ground fill set on a card
   * would be the card's own colour and the positions would vanish into it.
   */
  readonly surface?: "ground" | "card";
  readonly className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      data-surface={surface}
      style={{ "--segments": options.length } as CSSProperties}
      className={cn("segmented", className)}
    >
      {options.map(({ value: option, label: text, Icon, count, testId }) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          data-on={value === option ? "" : undefined}
          data-testid={testId}
          onClick={() => onChange(option)}
          className="segment"
        >
          {Icon === undefined ? null : <Icon className="size-4" aria-hidden="true" />}
          <span className={cn(compact && "sr-only sm:not-sr-only")}>{text}</span>
          {count === undefined ? null : (
            <span className="font-mono text-xs font-medium tabular-nums">{count}</span>
          )}
        </button>
      ))}
    </div>
  );
}
