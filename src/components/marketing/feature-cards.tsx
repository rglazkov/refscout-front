import Link from "next/link";
import { FileTextIcon, PlugIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { FeatureIcon } from "@/components/marketing/feature-icon";
import { cn } from "@/lib/cn";
import { listFeatures } from "@/lib/content/features";
import { type Locale } from "@/lib/i18n";
import { localizedPath } from "@/lib/seo";

/**
 * The check cards. The list comes from the files in content/{locale}/features:
 * add a file and both a card and a page appear, delete it and both are gone.
 *
 * The name and description come from the file's front matter, and failing that
 * from the dictionary: adding a check stays a single action, while the names of
 * checks already described go on living where the rest of the interface text
 * lives.
 */
export async function FeatureCards({ locale }: { readonly locale: Locale }) {
  const t = await getTranslations("features");
  const features = listFeatures(locale);
  const card = cn(
    "flex flex-1 flex-col gap-1.5 rounded-xl border border-border bg-card p-4",
    "shadow-sm transition-colors",
    // Hover and press change the colour of the border, never its width: the
    // card keeps the same hairline it draws at rest.
    "hover:border-primary active:border-primary",
  );

  const others = [
    {
      // The same reference check from inside an assistant.
      href: localizedPath("/mcp/", locale),
      Icon: PlugIcon,
      title: t("mcpTitle"),
      body: t("mcpBody"),
    },
    {
      // The form that writes an author's own disclosure.
      href: `${localizedPath("/ai-use/", locale)}#statement`,
      Icon: FileTextIcon,
      title: t("statementTitle"),
      body: t("statementBody"),
    },
  ];

  return (
    <ul className="grid gap-3 font-sans sm:grid-cols-2">
      {features.map((feature) => (
        <li key={feature.id} className="flex">
          <Link
            href={localizedPath(feature.path, locale)}
            data-check={feature.check}
            className={card}
          >
            <span className="flex items-center gap-1.5 text-lg font-semibold">
              <FeatureIcon name={feature.icon} className="size-4 text-primary" />
              {feature.name}
            </span>
            <span className="text-sm leading-relaxed text-muted-foreground">
              {feature.summary}
            </span>
            <span className="mt-0.5 text-xs font-semibold text-primary">
              {t("readMore")}
            </span>
          </Link>
        </li>
      ))}
      {/* A way in and a paper to take away rather than checks, so they have
          pages of their own and no files among the checks. */}
      {others.map(({ href, Icon, title, body }) => (
        <li key={href} className="flex">
          <Link href={href} className={card}>
            <span className="flex items-center gap-1.5 text-lg font-semibold">
              <Icon className="size-4 text-primary" aria-hidden="true" />
              {title}
            </span>
            <span className="text-sm leading-relaxed text-muted-foreground">{body}</span>
            <span className="mt-0.5 text-xs font-semibold text-primary">
              {t("readMore")}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
