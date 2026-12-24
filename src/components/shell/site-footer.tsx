import Link from "next/link";
import { useTranslations } from "next-intl";

import { FeedbackMount } from "@/components/shell/feedback-mount";
import { site } from "@/lib/brand";
import { type Locale } from "@/lib/i18n";
import { localizedPath } from "@/lib/seo";

/**
 * The same footer on every page, so that who runs the service and how to reach
 * them can be found from anywhere rather than from one page somebody has to
 * know about. The company and the support address come from the brand config,
 * like every other fact about the brand.
 *
 * It carries no copyright year. There is no server here: the pages are built
 * once and served as files, so a year rendered from the clock is the year of
 * the build, and the site would go on claiming it until somebody happened to
 * rebuild.
 *
 * The links name only pages that exist. A link to a page that is not there is
 * a broken promise on every page of the site at once, so each one is added
 * together with its page.
 */
const linkClass =
  "rounded-sm text-muted-foreground transition-colors hover:text-foreground active:text-foreground";

export function SiteFooter({ locale }: { readonly locale: Locale }) {
  const t = useTranslations("footer");
  const nav = useTranslations("nav");

  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-4 text-xs text-muted-foreground">
        <Link className={linkClass} href={localizedPath("/guides/", locale)}>
          {nav("guides")}
        </Link>
        <Link className={linkClass} href={localizedPath("/mcp/", locale)}>
          {nav("mcp")}
        </Link>
        <Link className={linkClass} href={localizedPath("/pricing/", locale)}>
          {nav("pricing")}
        </Link>
        <Link className={linkClass} href={localizedPath("/privacy/", locale)}>
          {t("privacy")}
        </Link>
        <Link className={linkClass} href={localizedPath("/terms/", locale)}>
          {t("terms")}
        </Link>
        <Link className={linkClass} href={localizedPath("/ai-use/", locale)}>
          {t("aiUse")}
        </Link>
        <a className={linkClass} href={`mailto:${site.supportEmail}`}>
          {t("support")}
        </a>
        <span>
          {t("runBy", { entity: site.legalEntity, country: site.legalCountry })}
        </span>
        {/* Reporting a problem, and the switch that stops the automatic
            reports. Both stand on every page: an error state is not the only
            place somebody notices that something is wrong, and a switch that
            has to be hunted for is not one a person can be said to have. */}
        <FeedbackMount />
      </div>
    </footer>
  );
}
