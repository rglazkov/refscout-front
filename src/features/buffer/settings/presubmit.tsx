"use client";

import { CheckIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/cn";
import {
  type BufferItem,
  type PresubmitCheck,
  presubmitChecksOffered,
} from "@/lib/domain";
import { useBufferStore } from "@/stores";

import { VenueField } from "../venue-field";
import { Section } from "./section";

/**
 * PreSubmit is several checks in one, and the person chooses which of them run.
 * The venue stands first because it decides the row under it: checking against
 * the venue's rules needs a venue, and a venue may bring a sub-check of its own
 * that joins the row when it is chosen.
 */
export function PresubmitSettings({ item }: { readonly item: BufferItem }) {
  const t = useTranslations("buffer.settings");
  const setOptions = useBufferStore((state) => state.setOptions);
  const on = item.options.presubmit.checks;
  const toggle = (check: PresubmitCheck, next: boolean) =>
    setOptions(item.id, "presubmit", {
      checks: next ? [...on, check] : on.filter((candidate) => candidate !== check),
    });

  return (
    <Section module="presubmit">
      <VenueField item={item} />
      <div
        className="flex flex-wrap gap-1.5"
        role="group"
        aria-label={t("presubmitChecks")}
        data-testid="presubmit-checks"
      >
        {presubmitChecksOffered(item.venue).map((check) => (
          <SubcheckChip
            key={check}
            label={t(`presubmitCheck.${check}`)}
            check={check}
            checked={on.includes(check)}
            onToggle={(next) => toggle(check, next)}
          />
        ))}
      </div>
    </Section>
  );
}

/**
 * One sub-check, on or off. It is drawn as the checks on the card are - a name
 * with a small box in front of it, the whole chip the target - one size down,
 * because it is a part of the check above it rather than a check of its own.
 */
function SubcheckChip({
  label,
  check,
  checked,
  onToggle,
}: {
  readonly label: string;
  readonly check: PresubmitCheck;
  readonly checked: boolean;
  readonly onToggle: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      data-testid={`presubmit-check-${check}`}
      className={cn(
        "control-shape inline-flex h-8 items-center gap-1.5 border border-input bg-control-card px-3 text-xs font-semibold text-foreground [--control-h:2rem]",
        checked && "border-primary bg-primary text-primary-foreground",
      )}
      onClick={() => onToggle(!checked)}
    >
      <span
        className={cn(
          "grid size-3.5 place-items-center rounded-[4px] border-[1.5px] border-current opacity-55",
          checked &&
            "border-primary-foreground bg-primary-foreground text-primary opacity-100",
        )}
        aria-hidden="true"
      >
        {checked ? <CheckIcon className="size-2.5 stroke-[3]" /> : null}
      </span>
      {label}
    </button>
  );
}
