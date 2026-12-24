import Link from "next/link";
import { CheckIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { site } from "@/lib/brand";
import { richTags, type Locale } from "@/lib/i18n";
import { localizedPath } from "@/lib/seo";

/** What stays free after the beta, in the order the page lists it. */
const staysFree = [
  "references",
  "retractions",
  "doi",
  "bibcheck",
  "glossary",
  "diffchecker",
  "scout",
  "mcp",
] as const;

/** What is free today and will be charged for later. */
const paidLater = ["fullCheck", "ai"] as const;

const CARD = "flex flex-col gap-4 rounded-[2rem] px-7 py-6";
const TITLE =
  "font-serif text-xl leading-[1.2] font-semibold tracking-display text-balance";

/**
 * Pricing is two short lists rather than a long text, so the page is assembled
 * from components and its strings live in the dictionary like the rest of the
 * interface text.
 *
 * Nothing is sold here while everything is free: the page says what stays free
 * and what will not, and its one button leads into the product. A subscription
 * is bought and managed on the account page.
 */
export async function PricingPage({ locale }: { readonly locale: Locale }) {
  const t = await getTranslations("pricing");

  return (
    <div
      data-region="reading"
      className="mx-auto flex max-w-4xl flex-col gap-8 px-6 py-8"
    >
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-3xl leading-tight font-bold tracking-display text-balance">
          {t.rich("title", richTags)}
        </h1>
        <p className="max-w-[60ch] text-lg text-muted-foreground">{t("lead")}</p>
      </div>

      {/* What a person is deciding on a free page is what happens afterwards,
          so the two answers stand side by side. */}
      <div className="grid gap-3 font-sans nav:grid-cols-2">
        <section className={`${CARD} border border-primary/40 bg-card`}>
          <h2 className={TITLE}>{t("free.title")}</h2>
          <ul className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
            {staysFree.map((id) => (
              <li key={id} className="flex items-start gap-2">
                <CheckIcon className="mt-1 size-4 shrink-0 text-ok" aria-hidden="true" />
                {t(`free.items.${id}`)}
              </li>
            ))}
          </ul>
          <p className="mt-auto text-sm text-muted-foreground">{t("free.note")}</p>
        </section>

        <section className={`${CARD} border border-transparent bg-card`}>
          <h2 className={TITLE}>{t("later.title")}</h2>
          <ul className="ms-4 flex list-disc flex-col gap-2.5">
            {paidLater.map((id) => (
              <li key={id} className="ps-1">
                {t(`later.items.${id}`)}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="flex flex-col items-center gap-5 text-center">
        <p className="max-w-[60ch] text-lg text-pretty">{t("promise")}</p>
        <Button asChild>
          <Link href={localizedPath("/", locale)}>
            {t("start", { brandName: site.name })}
          </Link>
        </Button>
      </div>
    </div>
  );
}
