"use client";

import { MessageSquareWarningIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import type { CheckedReference, ModuleId } from "@/lib/domain";
import { breadcrumb, type ReportedReference } from "@/lib/telemetry";
import { useReportStore } from "@/stores";

/**
 * "This result is wrong", under a finding wherever one is read: on its row in a
 * results card and on its card beside the text.
 *
 * It opens the same form as "Report a problem", already filled in with the
 * finding it was pressed on - its module, its code and the identifier the server
 * gave it - and with the request that brought the result, so support can find
 * the answer in the server's log. Pressed about a bibliography entry, it also
 * carries the entry as the check named it - title, DOI and the record matched -
 * so the check can be repeated; the form lists it as a line of its own that the
 * person can untick. The person writes what is wrong in their own words.
 */
/** The entry as a report carries it: what the check's own record says of it. */
function reportedReference(reference: CheckedReference): ReportedReference | undefined {
  // The record of the first source that holds the work - the one "Checked in"
  // links to - with the scheme the result carried, never anything else.
  const found = reference.sources.find((source) => source.status === "found")?.url;
  const url = found !== undefined && /^https?:\/\//.test(found) ? found : undefined;
  const reported: ReportedReference = {
    ...(reference.title === undefined ? {} : { title: reference.title }),
    ...(reference.doi === undefined ? {} : { doi: reference.doi }),
    ...(url === undefined ? {} : { url }),
  };
  // An address alone does not say which work was meant, so an entry with
  // neither a title nor a DOI is not sent.
  return reference.title === undefined && reference.doi === undefined
    ? undefined
    : reported;
}

export function WrongResultButton({
  module,
  code,
  issueId,
  requestId,
  reference,
  variant = "outlined",
}: {
  readonly module: ModuleId;
  readonly code: string;
  readonly issueId: string;
  readonly requestId?: string;
  /** The checked entry the result is about, when there is one. */
  readonly reference?: CheckedReference;
  readonly variant?: "outlined" | "outlinedOnCard";
}) {
  const t = useTranslations("feedback");
  const openReport = useReportStore((state) => state.openReport);

  return (
    <Button
      type="button"
      size="xs"
      variant={variant}
      data-testid="wrong-result"
      onClick={() => {
        breadcrumb("open-report", "started");
        openReport(
          requestId,
          { module, code, issueId },
          reference === undefined ? undefined : reportedReference(reference),
        );
      }}
    >
      <MessageSquareWarningIcon aria-hidden="true" />
      {t("wrongResult")}
    </Button>
  );
}
