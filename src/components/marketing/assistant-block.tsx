import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { site } from "@/lib/brand";
import { richTags, type Locale } from "@/lib/i18n";
import { localizedPath } from "@/lib/seo";

/**
 * The product inside somebody's own assistant: one sentence and the way to the
 * page that sets it up. The block stands on the tonal fill, so its button is the
 * filled one - a tonal button here would be the colour of the ground it is on.
 */
const HEADING_ID = "assistant-title";

export async function AssistantBlock({ locale }: { readonly locale: Locale }) {
  const t = await getTranslations("workspace.assistant");

  return (
    <section aria-labelledby={HEADING_ID} className="px-3 pt-16">
      <div className="flex flex-wrap items-center gap-6 rounded-[2rem] bg-primary-soft px-8 py-7 text-primary-soft-foreground">
        <div className="min-w-64 flex-1">
          <h2
            id={HEADING_ID}
            className="font-serif text-2xl leading-[1.08] font-semibold tracking-display text-balance"
          >
            {t.rich("title", richTags)}
          </h2>
          <p className="mt-2 text-base">{t("body", { brandName: site.name })}</p>
        </div>
        <Button asChild size="lg">
          <Link href={localizedPath("/mcp/", locale)}>{t("link")}</Link>
        </Button>
      </div>
    </section>
  );
}
