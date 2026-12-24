import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/brand";
import { listFeatures } from "@/lib/content/features";
import { listGuides } from "@/lib/content/guides";
import { defaultLocale, locales } from "@/lib/i18n";
import { localizedPath, routes } from "@/lib/seo";

export const dynamic = "force-static";

/**
 * The sitemap is generated from the list of routes and the translations that
 * actually exist, rather than written by hand. An untranslated page does not
 * make it in: half-translated pages must not appear in search results.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  // The check pages are not listed by hand: the sitemap is built from the same
  // files the pages themselves are built from, or it falls behind.
  const paths = [
    ...routes.filter((route) => route.indexable).map((route) => route.path),
    ...listFeatures(defaultLocale).map((feature) => feature.path),
  ];

  const pages = paths.map((path) => ({
    url: absoluteUrl(localizedPath(path, defaultLocale)),
    alternates: {
      languages: Object.fromEntries(
        locales.map((locale) => [locale, absoluteUrl(localizedPath(path, locale))]),
      ),
    },
  }));

  // A post is in the map in every language it is written in, and only in
  // those: a post that has not been translated has no page in that language,
  // and an address that answers nothing must not be advertised.
  const posts = locales.flatMap((locale) =>
    listGuides(locale).map((guide) => {
      const written = locales.filter((other) =>
        listGuides(other).some((candidate) => candidate.slug === guide.slug),
      );
      return {
        url: absoluteUrl(localizedPath(guide.path, locale)),
        lastModified: guide.updated ?? guide.date,
        alternates: {
          languages: Object.fromEntries(
            written.map((other) => [
              other,
              absoluteUrl(localizedPath(guide.path, other)),
            ]),
          ),
        },
      };
    }),
  );

  return [...pages, ...posts];
}
