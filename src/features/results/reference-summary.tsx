"use client";

import { useFormatter, useTranslations } from "next-intl";

import { type Issue, type ReferenceVerdict } from "@/lib/domain";

import { referenceSummary, SUMMARY_ORDER, type ReferenceSummary } from "./findings-view";

/**
 * The references of one BibCheck result in one sentence, the serious outcomes
 * first: "6 references checked: 1 retracted, 2 differ from the record, 1 not
 * checked, 2 match the record". It is the first thing on the card, because it
 * is what the person came to learn and what the home page says they will get.
 *
 * A result that lists findings only - the server sends the full list behind a
 * switch - says what it knows, "3 references need a look: ...", and says that
 * the references without a finding are not listed. It never states how many
 * matched: that number is not in such a result.
 */
export function useSummaryLine(): (summary: ReferenceSummary) => string {
  const t = useTranslations("results.reference.counts");
  const format = useFormatter();
  const outcomes = useOutcomeParts();
  return (summary) => {
    const parts = outcomes(summary.counts);
    const lead =
      summary.checked === undefined
        ? t("needLook", {
            count: summary.attention,
            number: format.number(summary.attention),
          })
        : summary.total === undefined
          ? t("checked", {
              count: summary.checked,
              number: format.number(summary.checked),
            })
          : t("checkedOf", {
              number: format.number(summary.checked),
              total: format.number(summary.total),
            });
    return parts.length === 0 ? lead : `${lead}: ${parts.join(", ")}`;
  };
}

/**
 * Each outcome that happened at least once, with its number, the serious ones
 * first. An outcome that did not happen is left out rather than printed as a
 * zero.
 */
export function useOutcomeParts(): (
  counts: Readonly<Record<ReferenceVerdict, number>>,
) => readonly string[] {
  const t = useTranslations("results.reference.counts");
  return (counts) => {
    const word = (verdict: ReferenceVerdict): string => {
      const count = counts[verdict];
      switch (verdict) {
        case "retracted":
          return t("retracted", { count });
        case "mismatch":
          return t("mismatch", { count });
        case "not-found":
          return t("notFound", { count });
        case "partial":
          return t("partial", { count });
        case "unchecked":
          return t("unchecked", { count });
        case "unverifiable":
          return t("unverifiable", { count });
        case "verified":
          return t("verified", { count });
      }
    };
    return SUMMARY_ORDER.filter((verdict) => counts[verdict] > 0).map(word);
  };
}

export function ReferenceSummaryLine({
  issues,
  references,
  total,
}: {
  readonly issues: readonly Issue[];
  readonly references: readonly { readonly verdict: string }[];
  readonly total?: number;
}) {
  const t = useTranslations("results.reference.counts");
  const line = useSummaryLine();
  const summary = referenceSummary(issues, references, total);
  if (summary === null) return null;
  return (
    <div data-testid="reference-summary" data-complete={summary.complete}>
      <p className="text-sm leading-[1.45] font-medium" data-testid="reference-counts">
        {line(summary)
          .split(/(\d[\d,.\u00a0\u202f]*)/)
          .map((piece, index) =>
            /^\d/.test(piece) ? (
              <span key={index} className="font-mono tabular-nums">
                {piece}
              </span>
            ) : (
              piece
            ),
          )}
      </p>
      {summary.complete ? null : (
        <p className="mt-0.5 text-xs text-muted-foreground" data-testid="findings-only">
          {t("findingsOnly")}
        </p>
      )}
    </div>
  );
}
