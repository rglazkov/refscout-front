"use client";

import { RotateCcwIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { openPrevious } from "@/lib/boot";
import { usePreviousStore } from "@/stores";

/**
 * The check "New check" set aside, one press from coming back. It stands under
 * the mode buttons on the empty first screen and leaves with them: opening it
 * makes it the current check again, and there is nothing on an empty screen for
 * it to replace.
 */
export function PreviousCheckRow() {
  const previous = usePreviousStore((state) => state.previous);
  if (previous === null) return null;
  return <Row at={previous.at} names={previous.names} />;
}

function Row({ at, names }: { readonly at: number; readonly names: readonly string[] }) {
  const t = useTranslations("workspace.previous");
  const format = useFormatter();
  const named = documentNames(names, (count) => t("more", { count }));
  const date = format.dateTime(new Date(at), { day: "numeric", month: "short" });

  return (
    <button
      type="button"
      data-testid="previous-check"
      className="flex w-full basis-full flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-[1.375rem] border bg-card px-4 py-2.5 text-left text-sm transition-colors hover:bg-primary-soft"
      onClick={openPrevious}
    >
      <RotateCcwIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
      <span className="shrink-0">{t("label")}</span>
      {/* The names take the room that is left and are cut to it. With no room
          for even a few letters the row takes a second line. */}
      <span className="max-w-max min-w-[5ch] flex-1 truncate text-muted-foreground">
        {named}
      </span>
      <span className="shrink-0 font-mono text-muted-foreground">{date}</span>
      <b className="ms-auto shrink-0 font-semibold text-primary">{t("open")}</b>
    </button>
  );
}

/**
 * The check named by its documents: the first two, and how many more. A
 * buffer of twenty files is still a check a person recognises by its first
 * names, and twenty names do not fit a line.
 */
export function documentNames(
  names: readonly string[],
  more: (count: number) => string,
): string {
  const shown = names.slice(0, 2).join(", ");
  const rest = names.length - 2;
  return rest > 0 ? `${shown} ${more(rest)}` : shown;
}
