"use client";

import * as React from "react";
import { LoaderIcon, RefreshCwIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { messageKeyFor } from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  type CheckedReference,
  type ModuleId,
  type ModuleStatus,
  resultKey,
} from "@/lib/domain";
import { useWording } from "@/lib/i18n";
import { type Recheck, useJobStore } from "@/stores";

import { isOpenReference } from "./findings-view";
import { useSourceName } from "./source-name";

/**
 * Checking again what a finished check left open.
 *
 * A database that did not answer a minute ago may answer now, and a long text
 * can be read in more than one pass. The result stays on screen while it
 * happens: the card says that the check is running again, its buttons wait, and
 * the new result takes the old one's place when it has arrived.
 *
 * One request at a time for one check, because the server runs one. So every
 * button of a card reads its state from here rather than keeping its own, and
 * a press on an entry's row makes the card's button wait as well.
 */
export type CheckAgainState = {
  /** The request is on its way, or the check is running. */
  readonly busy: boolean;
  /** The entry being checked again, when it is one entry. */
  readonly referenceId?: string;
  /** Every run this check allows has been made. */
  readonly spent?: { readonly attempts?: number };
  readonly refused?: Recheck;
  readonly ask: (referenceId?: string) => void;
};

/** Nothing to press outside a card that can be checked again. */
export const CheckAgainContext = React.createContext<CheckAgainState | null>(null);

export function useCheckAgain(
  docId: string,
  module: ModuleId,
  status: ModuleStatus,
  onRecheck: ((referenceId?: string) => void) | undefined,
): CheckAgainState | null {
  const recheck = useJobStore((state) => state.rechecks[resultKey(docId, module)]);
  // The card is drawn anew by every poll, and a new function each time would
  // redraw every row of a dissertation's bibliography with it.
  const latest = React.useRef(onRecheck);
  React.useEffect(() => {
    latest.current = onRecheck;
  }, [onRecheck]);
  const ask = React.useCallback((referenceId?: string) => {
    latest.current?.(referenceId);
  }, []);
  const offered = onRecheck !== undefined;
  const { again, spent } = status;

  return React.useMemo(() => {
    if (!offered) return null;
    const busy = again !== undefined || recheck?.state === "asking";
    const referenceId = again === undefined ? recheck?.referenceId : again.referenceId;
    return {
      busy,
      ...(busy && referenceId !== undefined ? { referenceId } : {}),
      ...(spent === undefined ? {} : { spent }),
      ...(!busy && recheck?.state === "refused" ? { refused: recheck } : {}),
      ask,
    };
  }, [offered, again, spent, recheck, ask]);
}

/**
 * A button that runs a check again. It stays in the tab order while the check
 * is running, so the focus is where the person left it when the button comes
 * back.
 */
export function CheckAgainButton({
  busy,
  working = false,
  onPress,
  size = "xs",
  className,
  testId,
  children,
}: {
  readonly busy: boolean;
  /** This is the button whose request is being carried out. */
  readonly working?: boolean;
  readonly onPress: () => void;
  readonly size?: "xs" | "sm";
  readonly className?: string;
  readonly testId: string;
  readonly children: React.ReactNode;
}) {
  const t = useTranslations("results.again");
  return (
    <Button
      type="button"
      variant="outlinedOnCard"
      size={size}
      className={cn(
        "self-start",
        busy && "cursor-default",
        // The one at work stays at full strength, because what it says is news.
        busy && !working && "opacity-50",
        className,
      )}
      aria-disabled={busy}
      data-testid={testId}
      onClick={() => {
        if (!busy) onPress();
      }}
    >
      {working ? (
        <LoaderIcon className="animate-spin" aria-hidden="true" />
      ) : (
        <RefreshCwIcon aria-hidden="true" />
      )}
      {working ? t("running") : children}
    </Button>
  );
}

/** Why the check will not run again, in words, beside the button that asked. */
export function Refusal({ code }: { readonly code: string }) {
  const root = useTranslations();
  return (
    <p
      role="alert"
      className="text-xs leading-[1.45] text-critical"
      data-testid="check-again-refused"
    >
      {root(messageKeyFor(code))}
    </p>
  );
}

/** Every run is spent: said where the button was. */
export function Spent({ attempts }: { readonly attempts?: number | undefined }) {
  const t = useTranslations("results.again");
  return (
    <p
      className="text-xs leading-[1.45] text-muted-foreground"
      data-testid="check-again-spent"
    >
      {attempts === undefined
        ? t("spentUnknown")
        : t.rich("spent", {
            count: attempts,
            n: (chunks) => <span className="font-mono tabular-nums">{chunks}</span>,
          })}
    </p>
  );
}

/**
 * The card's own part: that the check is running again, and the one button for
 * everything a bibliography left open. A single open entry has its button on
 * its own row, so the card offers one from two of them on.
 */
export function CardCheckAgain({
  references,
  listOpen,
}: {
  readonly references: readonly CheckedReference[];
  /** The rows are on screen, so a refusal of one entry is said on its row. */
  readonly listOpen: boolean;
}) {
  const t = useTranslations("results.again");
  const again = React.useContext(CheckAgainContext);
  if (again === null) return null;
  const open = references.filter(isOpenReference).length;
  const refusal =
    again.refused !== undefined && (again.refused.referenceId === undefined || !listOpen)
      ? (again.refused.code ?? "")
      : null;

  return (
    <>
      {/* With a button on the card the button says it, in the place it already
          has. A line of its own would push the rows under it down, away from
          the pointer that has just pressed one of them, so it is drawn only
          where neither a button nor a row is there to say it. */}
      <Running busy={again.busy} seen={open < 2 && !listOpen} />
      {open < 2 || again.spent !== undefined ? null : (
        <CheckAgainButton
          busy={again.busy}
          working={again.busy}
          size="sm"
          testId="check-again-all"
          onPress={() => again.ask()}
        >
          {t("all", { count: open })}
        </CheckAgainButton>
      )}
      {open > 0 && again.spent !== undefined ? (
        <Spent attempts={again.spent.attempts} />
      ) : null}
      {refusal === null ? null : <Refusal code={refusal} />}
    </>
  );
}

/**
 * The line that says the check is running again. The element is there from the
 * start, because a reader that is told of a change listens to a place, not to
 * one that appears together with its words.
 */
function Running({
  busy,
  seen = true,
}: {
  readonly busy: boolean;
  readonly seen?: boolean;
}) {
  const t = useTranslations("results.again");
  return (
    <p
      role="status"
      className={cn(
        "flex items-center gap-1.5 text-xs text-muted-foreground",
        (!busy || !seen) && "sr-only",
      )}
      data-testid="checking-again"
    >
      {busy ? (
        <>
          <LoaderIcon className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />
          {t("running")}
        </>
      ) : null}
    </p>
  );
}

/** The fields a comparison left out, as words inside a sentence. */
function useFieldName(): (field: string) => string {
  const phrase = useWording();
  return (field) => phrase(`results.again.field.${field}`, undefined, field);
}

/**
 * One entry a source left open: what was not compared, which database did not
 * answer, and the button that asks again. It stands wherever the entry's own
 * result is read, in its row and in the row of a finding about it.
 */
export function ReferenceCheckAgain({
  reference,
  controls,
}: {
  readonly reference: CheckedReference;
  /** The row has been opened, so its buttons are built. */
  readonly controls: boolean;
}) {
  const t = useTranslations("results.again");
  const format = useFormatter();
  const sourceName = useSourceName();
  const fieldName = useFieldName();
  const again = React.useContext(CheckAgainContext);
  if (!isOpenReference(reference)) return null;

  const silent = reference.sources
    .filter((source) => source.status === "failed")
    .map((source) => sourceName(source.source));
  const reasons = [
    ...(reference.notCompared === undefined
      ? []
      : [t("notCompared", { fields: reference.notCompared.map(fieldName).join(", ") })]),
    ...(silent.length === 0
      ? []
      : [t("silent", { sources: format.list(silent, { type: "conjunction" }) })]),
  ];
  const mine =
    again?.referenceId === undefined || again.referenceId === reference.referenceId;

  return (
    <div
      className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs"
      data-testid="reference-open"
    >
      {reasons.length === 0 ? null : (
        <span className="min-w-0 leading-[1.45]" data-testid="check-again-reason">
          {reasons.join(" ")}
        </span>
      )}
      {again === null || !controls ? null : again.spent !== undefined ? (
        <Spent attempts={again.spent.attempts} />
      ) : (
        <CheckAgainButton
          busy={again.busy}
          working={again.busy && mine}
          testId="check-again"
          onPress={() => again.ask(reference.referenceId)}
        >
          {t("one")}
        </CheckAgainButton>
      )}
      {again?.refused?.referenceId === reference.referenceId ? (
        <Refusal code={again.refused.code ?? ""} />
      ) : null}
    </div>
  );
}

/**
 * How much of the text Cite read for claims, said when it did not read all of
 * it, with the button that reads the rest. The card and the window over the
 * page draw this one element, so the two never name different numbers.
 */
export function ClaimCoverage({
  claims,
}: {
  readonly claims: { readonly checked: number; readonly total: number } | undefined;
}) {
  const t = useTranslations("results.cite");
  const again = React.useContext(CheckAgainContext);
  if (claims === undefined || claims.checked >= claims.total) return null;
  return (
    <div
      className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5"
      data-testid="cite-coverage"
    >
      <p className="text-sm leading-[1.45]">
        {t.rich("coverage", {
          checked: claims.checked,
          total: claims.total,
          n: (chunks) => <span className="font-mono tabular-nums">{chunks}</span>,
        })}
      </p>
      {again === null ? null : again.spent !== undefined ? (
        <Spent attempts={again.spent.attempts} />
      ) : (
        <CheckAgainButton
          busy={again.busy}
          working={again.busy}
          size="sm"
          testId="cite-check-rest"
          onPress={() => again.ask()}
        >
          {t("checkRest", { count: claims.total - claims.checked })}
        </CheckAgainButton>
      )}
      {again?.refused === undefined ? null : <Refusal code={again.refused.code ?? ""} />}
      {/* The button says it to whoever is looking at it, and this to whoever is
          not. */}
      {again === null ? null : <Running busy={again.busy} seen={false} />}
    </div>
  );
}
