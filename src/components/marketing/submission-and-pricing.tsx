import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { planPrice } from "@/lib/entitlements";
import { richTags, type Locale } from "@/lib/i18n";
import { localizedPath } from "@/lib/seo";

/**
 * Two short blocks at the foot of the home page, side by side on a wide screen.
 *
 * The first speaks to somebody whose venue runs its own check on submission:
 * the two things such a check refuses a manuscript for most often are a
 * reference that does not exist and a broken cross-reference, which LaTeX
 * prints as "??".
 *
 * The second says what the reference check costs, which is nothing, and leads to
 * the pricing page. The price of the paid plan is read from the same record the
 * pricing page and the structured data read, so the block shows a price line on
 * the day that record holds a price and says nothing about one before.
 */
const PUBLISHER_ID = "publisher-check-title";
const PRICING_ID = "pricing-teaser-title";

const CARD = "flex flex-col gap-3 rounded-[2rem] bg-card px-7 py-6";
const TITLE =
  "font-serif text-xl leading-[1.2] font-semibold tracking-display text-balance";

export async function SubmissionAndPricing({ locale }: { readonly locale: Locale }) {
  const publisher = await getTranslations("workspace.publisherCheck");
  const pricing = await getTranslations("workspace.pricingTeaser");
  const format = await getFormatter();
  const mono = (chunks: ReactNode) => <span className="font-mono text-sm">{chunks}</span>;

  return (
    <div className="grid grid-cols-1 gap-3 px-3 pt-16 nav:grid-cols-2">
      <section aria-labelledby={PUBLISHER_ID} className={CARD}>
        <h2 id={PUBLISHER_ID} className={TITLE}>
          {publisher.rich("title", richTags)}
        </h2>
        <p className="text-muted-foreground">{publisher.rich("body", { mono })}</p>
      </section>

      <section aria-labelledby={PRICING_ID} className={CARD}>
        <h2 id={PRICING_ID} className={TITLE}>
          {pricing.rich("title", richTags)}
        </h2>
        {planPrice.amount > 0 ? (
          <p
            className="font-mono text-sm text-muted-foreground"
            data-testid="teaser-price"
          >
            {pricing("paid", {
              price: format.number(planPrice.amount, {
                style: "currency",
                currency: planPrice.currency,
              }),
            })}
          </p>
        ) : null}
        <Button asChild variant="tonal" className="mt-auto self-start">
          <Link href={localizedPath("/pricing/", locale)}>{pricing("link")}</Link>
        </Button>
      </section>
    </div>
  );
}
