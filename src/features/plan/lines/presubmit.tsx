"use client";

import { useTranslations } from "next-intl";

import { cn } from "@/lib/cn";
import { type BufferItem, presubmitChecksOffered } from "@/lib/domain";

/**
 * PreSubmit's line in the plan: the venue it checks against, and the
 * sub-checks switched off beside it. The sub-checks switched off are named
 * here because the plan is where a person reads what will happen, and a check
 * that will not run is part of that.
 */
export function PresubmitPlanLine({ item }: { readonly item: BufferItem }) {
  const t = useTranslations("plan");
  const settingName = useTranslations("buffer.settings.presubmitCheck");
  const venue = item.venue;
  const switchedOff = presubmitChecksOffered(venue).filter(
    (check) => !item.options.presubmit.checks.includes(check),
  );

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="plan-venue">
      <span className="text-muted-foreground">{t("venuesLabel")}</span>
      <span
        className={cn(
          "rounded-sm border bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground",
          venue === undefined && "border-warning-border bg-warning-soft text-warning",
        )}
      >
        {venue?.source ?? t("venueNotSet")}
        {switchedOff.length === 0
          ? null
          : ` · ${t("without", {
              checks: switchedOff
                .map((check) => settingName(check).toLocaleLowerCase())
                .join(", "),
            })}`}
      </span>
    </div>
  );
}
