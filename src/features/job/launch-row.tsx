"use client";

import { PlayIcon } from "lucide-react";
import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { BlockedButton } from "@/components/ui/blocked-button";
import { useOnline } from "@/lib/offline";
import { Button } from "@/components/ui/button";
import { type BufferItem } from "@/lib/domain";
import { isPaidModule, paidAccessFor } from "@/lib/entitlements";
import { type Locale } from "@/lib/i18n";
import { localizedPath } from "@/lib/seo";
import { totalChars, useEntitlementsStore } from "@/stores";

import { hasText, sendingItems } from "@/features/plan/compute";

import { RunFailureNotice } from "./run-failure";
import { type RunFailure } from "./use-run";

/**
 * The button, and the sentence under it.
 *
 * The sentence is literal: "text will be sent: 3 documents, 61 800 characters".
 * It describes the fact of the action about to happen and makes no promise
 * about privacy - promises live in the privacy policy, not under a button.
 */
export function LaunchRow({
  items,
  pending,
  failure,
  onRun,
}: {
  readonly items: readonly BufferItem[];
  readonly pending: boolean;
  readonly failure: RunFailure | null;
  readonly onRun: (items: readonly BufferItem[], buffer: readonly BufferItem[]) => void;
}) {
  const t = useTranslations("job");
  const offline = useTranslations("workspace.offline");
  const format = useFormatter();
  const locale = useLocale() as Locale;
  const entitlements = useEntitlementsStore((state) => state.entitlements);
  /*
   * Running a check is one of the three things that genuinely need a server,
   * and offline it behaves like every other unavailable action here: not
   * `disabled`, still focusable, marked `aria-disabled`, and it says why where
   * the person pressed. A queue that sent the manuscript later would be worse
   * than the refusal - it would mean the text leaves the browser at some moment
   * other than the press of the button.
   */
  const connected = useOnline();

  // The companions go with them, so this number is the number that leaves.
  const sending = sendingItems(items, entitlements);
  // Which checks are paid is read from the one table of rights, not listed
  // again here: a boundary written out twice moves in one place first.
  const paidTicked = [
    ...new Set(items.flatMap((item) => item.checks.filter(isPaidModule))),
  ];
  const paidRequested = paidTicked.length > 0;
  const accessState = paidAccessFor(entitlements, paidTicked);
  if (items.length === 0) return null;

  /*
   * Why nothing can run, when nothing can - worked out, so that the sentence
   * names the one thing to do about it. It stands beside the button from the
   * start, in the place where the count of what will be sent stands otherwise:
   * a button that looks off with no word of why is a riddle, and "0 documents
   * will be sent" is not an answer to it.
   */
  const documents = items.filter((item) => item.attachedTo === undefined);
  const readable = documents.filter(hasText);
  const blocked = !connected
    ? offline("runNeedsNetwork")
    : sending.length > 0
      ? null
      : readable.length === 0
        ? t("blocked.noText")
        : readable.every((item) => item.checks.length === 0)
          ? t("blocked.noChecks")
          : t("blocked.locked");

  return (
    <div className="mt-4 rounded-xl border border-[color-mix(in_srgb,var(--primary)_28%,var(--border))] bg-[linear-gradient(180deg,var(--card),var(--primary-soft))] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-4 max-[767px]:flex-col max-[767px]:items-stretch">
        {/* A button that cannot run is not made `disabled`. It stays focusable,
            is marked `aria-disabled`, says why when it is pressed and reports
            the attempt - a grey button is a silent wall for the person and no
            signal at all for us. */}
        {blocked !== null ? (
          <BlockedButton action="job.run" reason={blocked} reasonShown size="xl">
            <PlayIcon aria-hidden="true" />
            {t("run")}
          </BlockedButton>
        ) : (
          <Button
            type="button"
            size="xl"
            onClick={() => onRun(sending, items)}
            data-testid="run"
            aria-busy={pending}
          >
            <PlayIcon aria-hidden="true" />
            {pending ? t("running") : t("run")}
          </Button>
        )}
        <div className="flex flex-col gap-0.5 text-right text-xs text-muted-foreground max-[767px]:text-left">
          {/* The mono face is for the quantities, not for the sentence around
              them: setting the whole line in it makes a label look like a
              measurement. */}
          {blocked !== null ? (
            <p
              className="max-w-md text-sm font-semibold text-foreground"
              data-testid="run-blocked"
            >
              {blocked}
            </p>
          ) : (
            <p data-testid="launch-line">
              <strong className="font-semibold text-foreground">
                {t("textToSend", { documents: sending.length })}
              </strong>{" "}
              ·{" "}
              <span className="font-mono">
                {t("characters", { chars: format.number(totalChars(sending)) })}
              </span>
            </p>
          )}
          {/* Shown only when a paid check is in the plan: a run of free checks
              has nothing to say here, because free checks have no limit for
              anybody.

              What it says is the server's answer for this person, case by
              case: `access` when paid access is open, and otherwise what each
              ticked paid check was answered with. A visitor without an account
              is told that signing in is free, and an account with its trial
              unspent is told the checks will run - "access closed" was said to
              both and was true of neither.

              And there is no number in it. The days of access are spent by the
              server, in the server's own time zone, from whichever device the
              person is using; anything counted down here would be a second
              opinion that is sometimes right. */}
          {paidRequested ? (
            <p data-testid="paid-access-line" data-access={accessState}>
              {accessState === "unknown"
                ? t("accessChecking")
                : accessState === "sign-in"
                  ? t.rich("accessSignIn", {
                      link: (chunks) => (
                        <Link
                          href={localizedPath("/account/", locale)}
                          className="font-semibold text-foreground underline underline-offset-2"
                          data-testid="sign-in-free"
                        >
                          {chunks}
                        </Link>
                      ),
                    })
                  : accessState === "trial"
                    ? t("accessTrial")
                    : accessState === "unavailable"
                      ? t("accessUnavailable")
                      : accessState === "closed"
                        ? t("accessLocked")
                        : entitlements?.periodEndsAt === undefined
                          ? t("accessOpen")
                          : t("accessOpenUntil", {
                              date: format.dateTime(new Date(entitlements.periodEndsAt), {
                                day: "numeric",
                                month: "short",
                              }),
                            })}
            </p>
          ) : null}
        </div>
      </div>

      {failure === null ? null : <RunFailureNotice failure={failure} />}
    </div>
  );
}
