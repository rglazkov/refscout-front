import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import { featurePath } from "@/lib/content/features";
import { richTags, type Locale } from "@/lib/i18n";
import { localizedPath } from "@/lib/seo";

/**
 * What one pass finds, told as the tasks a person has rather than as a list of
 * modules: seven tiles of different sizes and shapes, each leading to the page
 * of the check that does it. Built at build time and sent as HTML, so the home
 * page carries the words for search engines and no script for them.
 *
 * Each tile is one link, named by its heading and described by its sentence.
 * The small pictures inside - a sentence with a finding in it, the acronyms -
 * are illustrations of the sentence and are left out of what a screen reader
 * says, which would otherwise read every tile as a paragraph-long link.
 */
const HEADING_ID = "task-tiles-title";

/** The heading of every tile: the serif, with its accent from the dictionary. */
const TITLE = "font-serif text-xl leading-[1.2] font-semibold tracking-display";

function Tile({
  id,
  href,
  className,
  title,
  body,
  children,
}: {
  readonly id: string;
  readonly href: string;
  readonly className?: string;
  readonly title: ReactNode;
  readonly body: ReactNode;
  readonly children?: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn("tile", className)}
      aria-labelledby={`tile-${id}-title`}
      aria-describedby={`tile-${id}-body`}
      data-testid="task-tile"
    >
      {children}
      <div className="flex-1">
        <h3 id={`tile-${id}-title`} className={TITLE}>
          {title}
        </h3>
        <p id={`tile-${id}-body`} className="mt-2 text-base">
          {body}
        </p>
      </div>
    </Link>
  );
}

export async function TaskTiles({ locale }: { readonly locale: Locale }) {
  const t = await getTranslations("workspace.tiles");
  const to = (check: string) => localizedPath(featurePath(check), locale);
  const mono = (chunks: ReactNode) => <span className="font-mono text-xs">{chunks}</span>;

  return (
    <section aria-labelledby={HEADING_ID} className="px-3 pt-16">
      <h2
        id={HEADING_ID}
        className="font-serif text-2xl leading-[1.08] font-semibold tracking-display text-balance nav:text-3xl"
      >
        {t.rich("title", richTags)}
      </h2>

      <div className="tiles mt-6">
        <Tile
          id="reference"
          href={to("bibcheck")}
          className="tile-wide tile-a"
          title={t.rich("referenceTitle", richTags)}
          body={t("referenceBody")}
        >
          <div
            aria-hidden="true"
            className="order-last rounded-[1.25rem] bg-background px-[1.125rem] py-4 font-serif text-sm leading-[1.7] text-foreground"
          >
            {t.rich("referenceDemo", {
              hit: (chunks) => (
                <span className="border-b-2 border-critical bg-critical-soft">
                  {chunks}
                </span>
              ),
            })}
            <span className="mt-2.5 flex items-center gap-2 font-sans">
              <span className="size-2 rounded-full bg-critical" />
              <span className="font-semibold">{t("referenceFinding")}</span>
              <span className="font-mono text-2xs text-muted-foreground">
                {t("referencePage")}
              </span>
            </span>
          </div>
        </Tile>

        <Tile
          id="sources"
          href={to("scout")}
          className="tile-arch"
          title={t.rich("sourcesTitle", richTags)}
          body={t("sourcesBody")}
        />

        <Tile
          id="bib"
          href={to("bibcheck")}
          title={t.rich("bibTitle", richTags)}
          body={t.rich("bibBody", { mono })}
        >
          <span
            aria-hidden="true"
            className="font-mono text-3xl leading-none font-semibold text-primary"
          >
            {t("bibFigure")}
          </span>
        </Tile>

        <Tile
          id="submit"
          href={to("presubmit")}
          className="tile-primary"
          title={t.rich("submitTitle", richTags)}
          body={t("submitBody")}
        />

        <Tile
          id="glossary"
          href={to("glossary")}
          className="tile-wide tile-c"
          title={t.rich("glossaryTitle", richTags)}
          body={t("glossaryBody")}
        >
          <span
            aria-hidden="true"
            className="order-last font-mono text-xs text-muted-foreground nav:text-right"
          >
            {t.rich("glossaryFigure", { br: () => <br /> })}
          </span>
        </Tile>

        <Tile
          id="diff"
          href={to("diffchecker")}
          title={t.rich("diffTitle", richTags)}
          body={t("diffBody")}
        />

        <Tile
          id="cite"
          href={to("cite")}
          className="tile-cite"
          title={t.rich("citeTitle", richTags)}
          body={t("citeBody")}
        >
          {/* The one tile whose work involves a model, and it says so before
              the page does. */}
          <span className="order-last rounded-full border border-primary/35 bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary-soft-foreground">
            {t("citeBadge")}
          </span>
        </Tile>
      </div>
    </section>
  );
}
