import { getTranslations } from "next-intl/server";

import { site } from "@/lib/brand";
import { publicPath } from "@/lib/public-path";

/**
 * Where the references are looked up, in one row under the tiles.
 *
 * Two registries appear by their logos, each the file the registry publishes
 * for this use and drawn as it is - Crossref's "Metadata from Crossref" mark
 * comes with the condition that it is shown unaltered. A logo keeps its own
 * colours, so it stands on a light chip of its own in both themes: the marks are
 * drawn for a light ground, and recolouring one to suit a dark page would be
 * altering it. The other sources are named in the same grey as the rest of the
 * row.
 *
 * This list is the home page's own. It is not built from the sources a Scout
 * search can be filtered by, which are a different set with different reasons
 * for being in it.
 *
 * The line under the row is there because a logo beside a product reads as an
 * endorsement unless it is said otherwise.
 */
const HEADING_ID = "checked-against-title";

/** A registry's own mark on its chip. */
function Logo({ src, alt }: { readonly src: `/${string}`; readonly alt: string }) {
  return (
    <span className="inline-flex h-11 items-center rounded-lg border border-border bg-[var(--logo-ground)] px-3.5">
      {/* A plain image: the file is the registry's, and nothing here resizes or
          recompresses it. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={publicPath(src)} alt={alt} className="h-7 w-auto" />
    </span>
  );
}

export async function CheckedAgainst() {
  const t = await getTranslations("workspace.checkedAgainst");

  return (
    <section aria-labelledby={HEADING_ID} className="px-3 pt-16">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <h2
          id={HEADING_ID}
          className="font-mono text-2xs font-medium tracking-[0.08em] text-muted-foreground uppercase"
        >
          {t("title")}
        </h2>
        <Logo src="/sources/metadata-from-crossref.svg" alt={t("crossref")} />
        <Logo src="/sources/arxiv.svg" alt={t("arxiv")} />
        <p className="text-base text-muted-foreground">{t("names")}</p>
      </div>
      <p className="mt-3 text-2xs text-muted-foreground">
        {t("note", { brandName: site.name })}
      </p>
    </section>
  );
}
