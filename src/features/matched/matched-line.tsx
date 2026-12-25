"use client";

import * as React from "react";
import { CircleCheckIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/cn";

import { type Matched } from "./use-all-matched";

/** Runs now, or when the tab is next looked at: a check is often waited for elsewhere. */
function whenSeen(run: () => void): () => void {
  if (document.visibilityState === "visible") {
    run();
    return () => undefined;
  }
  const look = () => {
    if (document.visibilityState !== "visible") return;
    document.removeEventListener("visibilitychange", look);
    run();
  };
  document.addEventListener("visibilitychange", look);
  return () => document.removeEventListener("visibilitychange", look);
}

/**
 * The line above the results that says every reference matches. It says what was
 * established and no more: the entries agree with the records, which is not a
 * statement about the paper.
 *
 * The element is on the page from the start and only its content arrives, which
 * is what makes a screen reader announce it.
 */
export function MatchedLine({ count, claimFresh }: Matched) {
  const t = useTranslations("results");
  const line = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (count === null || !claimFresh()) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    return whenSeen(() => {
      void import("./celebrate")
        .then(({ celebrate }) => {
          if (line.current !== null) celebrate(line.current);
        })
        // The celebration is an extra: without it the line still stands.
        .catch(() => undefined);
    });
  }, [count, claimFresh]);

  return (
    <div
      ref={line}
      role="status"
      data-testid="all-matched"
      className={cn(
        count !== null &&
          "relative mb-4 flex items-center gap-3 overflow-hidden rounded-xl border border-ok-border bg-ok-soft p-3.5",
      )}
    >
      {count === null ? null : (
        <>
          <CircleCheckIcon
            aria-hidden="true"
            data-celebration-origin=""
            className="relative size-6 shrink-0 text-ok"
          />
          <p className="relative font-medium">{t("allMatched", { count })}</p>
        </>
      )}
    </div>
  );
}
