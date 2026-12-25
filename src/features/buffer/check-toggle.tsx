"use client";

import { CheckIcon, LockIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/cn";
import { type ModuleId } from "@/lib/domain";
import { useEntitlementsStore } from "@/stores";

/**
 * One check, ticked or not, on one document. It is a pressed button rather than
 * a checkbox because the whole chip is the target: a name with a small box in
 * front of it, and a press anywhere on the name answers the same question.
 *
 * It is drawn in the same way wherever checks are chosen - on the document's
 * card before the first run and in the dialogue that adds checks to the results
 * - because it is the same question in both places.
 */
export function CheckToggle({
  module,
  documentName,
  checked,
  locked,
  onToggle,
  onLocked,
}: {
  readonly module: ModuleId;
  readonly documentName: string;
  readonly checked: boolean;
  readonly locked: boolean;
  readonly onToggle: (checked: boolean) => void;
  readonly onLocked: () => void;
}) {
  const t = useTranslations("buffer");
  const checkName = useTranslations("capabilities");
  const shown = checked && !locked;
  // A lock a free sign-in opens is not called a paid check.
  const needsAccount = useEntitlementsStore(
    (state) => state.entitlements?.modules[module].lockReason === "requires-account",
  );

  return (
    <button
      type="button"
      aria-pressed={shown}
      aria-disabled={locked}
      data-state={shown ? "checked" : "unchecked"}
      data-locked={locked ? "" : undefined}
      data-testid={`check-${module}`}
      aria-label={
        locked
          ? needsAccount
            ? t("lockedCheckSignIn", { check: checkName(module), name: documentName })
            : t("lockedCheck", { check: checkName(module), name: documentName })
          : `${checkName(module)} — ${documentName}`
      }
      className={cn(
        // The chip takes its shape from the shared control rules: a pill while
        // it is off, a squarer shape in the product colour while it is on, and
        // corners pulled in under a press. A control on a card takes the card's
        // own control fill, or it is a border drawn on the card it stands on.
        "control-shape inline-flex min-h-9 max-w-full items-center gap-1.5 border border-input bg-control-card px-3.5 text-xs font-semibold text-foreground [--control-h:2.25rem]",
        shown && "border-primary bg-primary text-primary-foreground",
        locked && "opacity-60",
      )}
      onClick={() => (locked ? onLocked() : onToggle(!shown))}
    >
      <span
        className={cn(
          "grid size-3.5 place-items-center rounded-[4px] border-[1.5px] border-current opacity-55",
          shown &&
            "border-primary-foreground bg-primary-foreground text-primary opacity-100",
          locked && "border-0 opacity-100",
        )}
        aria-hidden="true"
      >
        {locked ? (
          <LockIcon className="size-3" />
        ) : shown ? (
          <CheckIcon className="size-2.5 stroke-[3]" />
        ) : null}
      </span>
      {checkName(module)}
    </button>
  );
}
