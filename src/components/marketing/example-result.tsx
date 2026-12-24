import { ChevronRightIcon, ExternalLinkIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import { richTags } from "@/lib/i18n";

/**
 * What a check gives back, shown before anybody has run one: a small reference
 * check card that looks like the real thing, with one finding opened.
 *
 * It is drawn from the same parts as the results screen - the linked column of
 * finding rows, each on the ground of its severity, and the severity word on its
 * chip - so when the results change their look, the example changes with them.
 * Its contents are fixed and live in the dictionary: an article that really was
 * retracted, with the record that says so, because an invented retraction would
 * be a strange first thing for a product selling verified references to show.
 *
 * It is built at build time and sent as HTML. The one thing in it that acts is
 * the link to the registry record, which opens in a new tab; the rest is a
 * picture of a card, and the rows are not buttons.
 */
const HEADING_ID = "example-title";

/** The counts of the example, written once so the line and the rows agree. */
const COUNTS = { checked: 42, verified: 39, retracted: 1, notFound: 2 } as const;

/** When the retraction notice was published, as the registry records it. */
const RETRACTION_YEAR = 2010;

/** The severity word on its chip, as the opened finding on a results card has it. */
function SeverityChip({
  tone,
  children,
}: {
  readonly tone: "critical" | "warning";
  readonly children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-sm border px-1.5 py-0.5 text-2xs font-semibold tracking-wide uppercase",
        tone === "critical" && "border-critical-border bg-critical-soft text-critical",
        tone === "warning" && "border-warning-border bg-warning-soft text-warning",
      )}
    >
      {children}
    </span>
  );
}

export async function ExampleResult() {
  const t = await getTranslations("workspace.example");
  const format = await getFormatter();
  const doi = t("retractedDoi");

  return (
    <section aria-labelledby={HEADING_ID} className="px-3 pt-16">
      <h2
        id={HEADING_ID}
        className="font-serif text-2xl leading-[1.08] font-semibold tracking-display text-balance"
      >
        {t.rich("title", richTags)}
      </h2>

      <div
        className="mt-6 flex max-w-3xl flex-col gap-3 rounded-[2rem] bg-card px-4 py-5 nav:px-7 nav:py-6"
        data-testid="example-result"
      >
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-serif text-xl font-semibold">{t("module")}</span>
          {/* The counts are quantities, so they are set in the mono face. */}
          <span className="font-mono text-xs text-muted-foreground">
            {t("counts", {
              checked: format.number(COUNTS.checked),
              verified: format.number(COUNTS.verified),
              retracted: format.number(COUNTS.retracted),
              notFound: format.number(COUNTS.notFound),
            })}
          </span>
        </p>

        <ul className="finding-rows">
          <li className="finding-row" data-severity="critical">
            <div className="flex flex-col gap-2 px-3.5 py-3 text-sm">
              {/* On a narrow screen the entry takes a line of its own under the
                  chip, rather than a column a few words wide beside it. */}
              <div className="flex flex-wrap items-start gap-x-2.5 gap-y-1.5">
                <SeverityChip tone="critical">{t("retracted")}</SeverityChip>
                {/* The entry as it stands in a bibliography, so it is set in the
                    serif, the face this product gives text out of a manuscript. */}
                <span className="order-last min-w-0 basis-full font-serif nav:order-none nav:flex-1 nav:basis-0">
                  {t.rich("retractedEntry", { i: (chunks) => <i>{chunks}</i> })}
                </span>
                <ChevronRightIcon
                  className="ms-auto size-4 shrink-0 rotate-90 text-muted-foreground"
                  aria-hidden="true"
                />
              </div>
              <p className="flex flex-col gap-1 text-xs text-muted-foreground nav:flex-row nav:flex-wrap nav:items-center nav:gap-x-1.5">
                <span>{t("retractedSource", { year: String(RETRACTION_YEAR) })}</span>
                <span aria-hidden="true" className="hidden nav:inline">
                  ·
                </span>
                <a
                  href={`https://doi.org/${doi}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 self-start rounded-sm font-mono break-all text-foreground underline underline-offset-2"
                  data-testid="example-record"
                >
                  {`doi.org/${doi}`}
                  <ExternalLinkIcon className="size-3.5 shrink-0" aria-hidden="true" />
                </a>
              </p>
            </div>
          </li>
          <li className="finding-row" data-severity="warning">
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm">
              <SeverityChip tone="warning">{t("notFound")}</SeverityChip>
              <span className="min-w-0 flex-1">
                {t("notFoundEntries", { count: COUNTS.notFound })}
              </span>
              <ChevronRightIcon
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </div>
          </li>
        </ul>

        <p className="px-3.5 text-xs text-muted-foreground">
          {t("verified", { count: format.number(COUNTS.verified) })}
        </p>
      </div>
    </section>
  );
}
