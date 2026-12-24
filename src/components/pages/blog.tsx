import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { PostCard, PostMeta } from "@/components/marketing/post-card";
import { CoverArt, quoteText } from "@/components/marketing/post-cover";
import { preloadFont } from "@/components/shell/preload-font";
import { Button } from "@/components/ui/button";
import { site } from "@/lib/brand";
import { cn } from "@/lib/cn";
import { findGuide, guidesAfter, listGuides, type Guide } from "@/lib/content/guides";
import { contentNameFor, loadPageBody } from "@/lib/content/pages";
import { richTags, type Locale } from "@/lib/i18n";
import { localizedPath } from "@/lib/seo";
import { blogPostingJsonLd, JsonLd } from "@/lib/seo/json-ld";

/** The pencil notes on the covers are the serif's italic, and stand at the top. */
const COVER_FACE = "literata-latin-opsz-italic";

/** How many posts the end of a post offers. */
const NEXT_SHOWN = 3;

const NEXT_ID = "blog-next-title";

/** How many posts stand in a row of the list where the page is widest. */
const COLUMNS = 3;

/**
 * Which posts are shown as their quotation, across two columns. One that comes
 * up with a single column left in its row is shown as an ordinary card, so that
 * every row but the last is full and the posts keep their order.
 */
function shownAsQuotation(posts: readonly Guide[]): ReadonlySet<string> {
  const wide = new Set<string>();
  let column = 0;
  for (const post of posts) {
    const spans = post.quote !== undefined && column + 2 <= COLUMNS;
    if (spans) wide.add(post.slug);
    column = (column + (spans ? 2 : 1)) % COLUMNS;
  }
  return wide;
}

/**
 * The blog: the list of posts at /guides/ and one post at /guides/{post}/.
 *
 * Both are laid out as a magazine and both are laid out by themselves: the
 * whole page comes out of the posts' files, so publishing a post is adding its
 * file and nothing else.
 *
 * Both are pages somebody came to read, so both are serif as a whole - the
 * reading region carries the family, and only what is not prose says otherwise:
 * a date is a quantity and is set in the monospaced face.
 */
export async function BlogPage({ locale }: { readonly locale: Locale }) {
  const t = await getTranslations("blog");
  const [latest, ...rest] = listGuides(locale);
  const quotations = shownAsQuotation(rest);
  preloadFont(COVER_FACE);

  return (
    <div data-region="reading" className="mx-auto max-w-6xl px-7 pt-8 pb-16">
      <div className="masthead">
        <h1 className="masthead-title">{t("title")}</h1>
        <p className="max-w-[30ch] text-xl leading-[1.45] text-balance">{t("lead")}</p>
      </div>

      {latest === undefined ? (
        <p className="pt-9 text-lg text-muted-foreground">{t("pending")}</p>
      ) : (
        // Newest first: the latest across the page, the rest three to a row,
        // and a post with a quotation shown as the quotation where two fit.
        <ul className="posts pt-9">
          <PostCard post={latest} locale={locale} as="h2" lead />
          {rest.map((post) => (
            <PostCard
              key={post.slug}
              post={post}
              locale={locale}
              as="h2"
              quote={quotations.has(post.slug)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * One post. Its cover opens to the full width of the page with the title on it,
 * so the card that was pressed and the page it led to are visibly one thing;
 * then the text, the way into the product the post was about, and what to read
 * next.
 */
export async function PostPage({
  locale,
  slug,
}: {
  readonly locale: Locale;
  readonly slug: string;
}) {
  const post = findGuide(slug, locale);
  if (post === undefined) notFound();

  const t = await getTranslations("blog");
  const Body = await loadPageBody(contentNameFor(post.path), locale);
  const next = guidesAfter(slug, NEXT_SHOWN, locale);
  const quoted = post.quote !== undefined;
  preloadFont(COVER_FACE);

  return (
    <div data-region="reading" className="mx-auto max-w-6xl px-7 pt-4 pb-16">
      <article>
        <JsonLd data={blogPostingJsonLd(post, locale)} />

        <Button asChild variant="text" size="sm" className="-ms-2 mb-2">
          <Link href={localizedPath("/guides/", locale)}>
            <ArrowLeftIcon aria-hidden="true" />
            {t("back")}
          </Link>
        </Button>

        <header
          className={cn("opening", quoted && "cover-glow opening-quote")}
          data-tone={quoted ? undefined : post.cover.tone}
        >
          {quoted ? (
            <p aria-hidden="true" className="opening-quote-text">
              {quoteText(post.quote)}
            </p>
          ) : null}
          <div className="opening-words">
            <p className="post-meta">
              <PostMeta post={post} />
              {post.updated === undefined ? null : (
                <time dateTime={post.updated}>
                  {t("updated", { date: post.updated })}
                </time>
              )}
            </p>
            <h1 className="text-2xl leading-[1.06] font-semibold tracking-display text-balance nav:text-3xl">
              {post.title}
            </h1>
            <p className="text-lg leading-[1.5] text-pretty">{post.summary}</p>
          </div>
          {quoted ? null : <CoverArt cover={post.cover} />}
        </header>

        {Body === null ? null : (
          // How a paragraph reads is decided once, in src/mdx-components.tsx;
          // this adds only where the parts of a post stand on its page.
          <div className="post-body">
            <Body />
          </div>
        )}

        <div className="post-end">
          <Button asChild size="lg">
            <Link href={localizedPath("/", locale)}>
              {t("try", { brandName: site.name })}
            </Link>
          </Button>
        </div>
      </article>

      {next.length === 0 ? null : (
        <section aria-labelledby={NEXT_ID} className="border-t-2 border-foreground pt-8">
          <h2
            id={NEXT_ID}
            className="text-2xl leading-[1.08] font-semibold tracking-display"
          >
            {t.rich("next", richTags)}
          </h2>
          <ul className="posts mt-6">
            {next.map((other) => (
              <PostCard
                key={other.slug}
                post={other}
                locale={locale}
                as="h3"
                summary={false}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
