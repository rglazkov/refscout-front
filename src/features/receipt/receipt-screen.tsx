"use client";

import * as React from "react";
import { BadgeCheckIcon, RotateCwIcon, ShieldAlertIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { ApiError, NetworkError, checkReportSummary, messageKeyFor } from "@/lib/api";
import { site } from "@/lib/brand";
import { type CheckSummary } from "@/lib/domain";
import { ReferenceCounts } from "@/features/results/receipt";

type State =
  | { readonly kind: "no-token" }
  | { readonly kind: "loading" }
  | { readonly kind: "answered"; readonly summary: CheckSummary }
  | { readonly kind: "failed"; readonly messageKey: string };

/**
 * The token from the address: everything after `#s=`. It travels in the
 * fragment, so the site's host never sees it, and it is read here once the
 * page is in a browser.
 */
function tokenOfAddress(): string | null {
  const hash = window.location.hash;
  if (!hash.startsWith("#s=")) return null;
  const token = hash.slice(3).trim();
  return token === "" ? null : token;
}

/**
 * The counts a confirmed receipt was issued with, as rows the counts line can
 * read: one per entry, carrying its verdict and nothing else.
 */
function rowsOf(
  counts: Readonly<Record<string, number>>,
): readonly { verdict: string }[] {
  return Object.entries(counts).flatMap(([verdict, count]) =>
    Array.from({ length: Math.max(0, Math.floor(count)) }, () => ({ verdict })),
  );
}

/**
 * The page the QR code on a printed verification receipt leads to. It is read
 * by somebody who may never have seen the product - a supervisor, an editor, a
 * committee - so it says first whether this site issued the receipt, then the
 * code, the date and the counts it was issued with. The rows are on the paper
 * in the reader's hands.
 */
export function ReceiptScreen() {
  const t = useTranslations("receipt");
  const root = useTranslations();
  const format = useFormatter();
  // The screen is drawn only in a browser, so the address is there to read
  // when its first state is chosen.
  const [token] = React.useState(tokenOfAddress);
  const [state, setState] = React.useState<State>(
    token === null ? { kind: "no-token" } : { kind: "loading" },
  );
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    if (token === null) return;
    const controller = new AbortController();
    checkReportSummary(token, { signal: controller.signal }).then(
      (summary) => setState({ kind: "answered", summary }),
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          kind: "failed",
          messageKey:
            error instanceof NetworkError
              ? "errors.codes.NETWORK_FAILED"
              : messageKeyFor(error instanceof ApiError ? error.failure.code : "unknown"),
        });
      },
    );
    return () => controller.abort();
  }, [token, attempt]);

  const date = (value: string): string => {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? value
      : format.dateTime(parsed, { dateStyle: "long", timeStyle: "short" });
  };

  const summary = state.kind === "answered" ? state.summary : null;
  const genuine = summary !== null && summary.status === "genuine";
  const counted = React.useMemo(
    () => (summary?.counts === undefined ? null : rowsOf(summary.counts)),
    [summary],
  );
  const notChecked = summary?.notChecked ?? 0;

  return (
    <div
      data-region="reading"
      className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-8"
      data-testid="receipt-screen"
      data-state={summary === null ? state.kind : summary.status}
    >
      <h1 className="text-3xl leading-tight font-bold tracking-display text-balance">
        {t("title")}
      </h1>

      {state.kind === "loading" ? (
        <p className="text-lg text-muted-foreground" role="status">
          {t("loading")}
        </p>
      ) : state.kind === "no-token" ? (
        <p className="text-lg text-muted-foreground">{t("noToken")}</p>
      ) : state.kind === "failed" ? (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-critical" data-testid="receipt-error">
            {root(state.messageKey)}
          </p>
          <Button
            type="button"
            variant="outlined"
            onClick={() => {
              setState({ kind: "loading" });
              setAttempt((n) => n + 1);
            }}
          >
            <RotateCwIcon aria-hidden="true" />
            {t("retry")}
          </Button>
        </div>
      ) : summary !== null && genuine ? (
        <>
          <p
            className="flex items-start gap-2 rounded-lg border border-ok-border bg-ok-soft p-3 text-ok"
            data-testid="receipt-genuine"
          >
            <BadgeCheckIcon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <span>{t("genuine", { brandName: site.name })}</span>
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {summary.checkedAt === undefined ? null : (
              <>
                <dt className="text-muted-foreground">{t("checkedAt")}</dt>
                <dd className="font-mono">{date(summary.checkedAt)}</dd>
              </>
            )}
            {summary.code === undefined ? null : (
              <>
                <dt className="text-muted-foreground">{t("code")}</dt>
                <dd className="font-mono" data-testid="receipt-code">
                  {summary.code}
                </dd>
              </>
            )}
          </dl>
          <div>
            {counted === null ? null : (
              <ReferenceCounts
                references={counted}
                {...(notChecked === 0 ? {} : { total: counted.length + notChecked })}
              />
            )}
            {notChecked === 0 ? null : (
              <p className="text-sm leading-[1.45]" data-testid="receipt-not-checked">
                {t.rich("notChecked", {
                  count: notChecked,
                  n: (chunks) => <span className="font-mono tabular-nums">{chunks}</span>,
                })}
              </p>
            )}
          </div>
        </>
      ) : summary !== null ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-critical-border bg-critical-soft p-3 text-critical"
          data-testid="receipt-refused"
        >
          <ShieldAlertIcon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <span>
            {summary.status === "changed"
              ? t("changed")
              : summary.status === "no_signature"
                ? t("noSignature", { brandName: site.name })
                : summary.status === "other_key"
                  ? t("otherKey")
                  : t("unknown")}
          </span>
        </p>
      ) : null}
    </div>
  );
}
