import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

import { PageTransition } from "@/components/motion/page-transition";
import { BlogPage, PostPage } from "@/components/pages/blog";
import { findGuide, listGuides } from "@/lib/content/guides";
import { isLocale, localeParams } from "@/lib/i18n";
import { buildGuideMetadata, buildMetadata } from "@/lib/seo";

type PageProps = {
  readonly params: Promise<{
    readonly locale: string;
    readonly slug?: readonly string[];
  }>;
};

/**
 * The list and every post, from one route. A static export refuses a route
 * that produces no page at all, and a language with no posts yet would be
 * exactly that if the posts had a route of their own - so the list is the page
 * this route always produces, and each post file adds one more.
 *
 * A post is a file per language: a language whose folder does not hold it gets
 * no page for it, rather than a page in the wrong language.
 */
export function generateStaticParams(): Array<{ locale: string; slug: string[] }> {
  return localeParams().flatMap(({ locale }) => [
    { locale, slug: [] },
    ...listGuides(locale).map((guide) => ({ locale, slug: [guide.slug] })),
  ]);
}

export const dynamicParams = false;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const [post] = slug ?? [];
  if (post === undefined) return buildMetadata("guides", locale);

  const guide = findGuide(post, locale);
  return guide === undefined ? {} : await buildGuideMetadata(guide, locale);
}

export default async function Page({ params }: PageProps) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();

  setRequestLocale(locale);
  const [post, ...rest] = slug ?? [];
  if (rest.length > 0) notFound();
  return (
    <PageTransition>
      {post === undefined ? (
        <BlogPage locale={locale} />
      ) : (
        <PostPage locale={locale} slug={post} />
      )}
    </PageTransition>
  );
}
