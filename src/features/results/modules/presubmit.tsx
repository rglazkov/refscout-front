"use client";

import { useTranslations } from "next-intl";

import { type BufferItem, presubmitChecksToSend, sendableVenue } from "@/lib/domain";

/**
 * The settings PreSubmit ran with, on its card. PreSubmit is several checks in
 * one, and a sub-check that was switched off must never read as one that
 * passed, so its card names the sub-checks the document went into the job with.
 */
export function PresubmitRanWith({ item }: { readonly item: BufferItem }) {
  const t = useTranslations("results");
  const subcheckName = useTranslations("buffer.settings.presubmitCheck");
  const ran = presubmitChecksToSend(item.options, sendableVenue(item.venue));
  return (
    <p className="text-xs text-muted-foreground" data-testid="ran-checks">
      {t("ranChecks", { checks: ran.map((check) => subcheckName(check)).join(" · ") })}
    </p>
  );
}
