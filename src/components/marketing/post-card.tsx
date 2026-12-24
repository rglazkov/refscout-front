import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { PostCover, quoteText } from "@/components/marketing/post-cover";
import { cn } from "@/lib/cn";
import type { Guide } from "@/lib/content/guides";
import type { Locale } from "@/lib/i18n";
import { localizedPath } from "@/lib/seo";

/** The topic, the day and the time a post takes: what a reader decides by. */
export async function PostMeta({ post }: { readonly post: Guide }) {
  const t = await getTranslations("blog");
  const [topic] = post.tags;

  return (
    <span className="post-meta">
      {topic === undefined ? null : <span className="post-topic">{topic}</span>}
      <time dateTime={post.date}>{post.date}</time>
      <span>{t("minutes", { count: post.minutes })}</span>
    </span>
  );
}

/**
 * A post in a list: its cover, what it is about and its title, all one link
 * named by the title.
 *
 * `lead` is the post a list opens with, at twice the size of the rest. `quote`
 * lets a post that has a quotation be shown as the quotation itself, across two
 * columns; everywhere else the quotation stands in the cover's place.
 */
export function PostCard({
  post,
  locale,
  as: Title,
  lead = false,
  quote = false,
  summary = true,
  className,
}: {
  readonly post: Guide;
  readonly locale: Locale;
  readonly as: "h2" | "h3";
  readonly lead?: boolean;
  readonly quote?: boolean;
  readonly summary?: boolean;
  readonly className?: string;
}) {
  const titleId = `post-${post.slug}`;
  const wide = quote && post.quote !== undefined;

  return (
    <li className={cn("post", lead && "post-lead", wide && "post-wide", className)}>
      <Link
        href={localizedPath(post.path, locale)}
        aria-labelledby={titleId}
        className={cn("post-link", wide && "cover-glow post-quote")}
      >
        {wide ? (
          <span aria-hidden="true" className="post-quote-text">
            {quoteText(post.quote ?? "")}
          </span>
        ) : (
          <PostCover post={post} />
        )}
        <span className="post-words">
          <PostMeta post={post} />
          <Title id={titleId} className="post-title">
            {post.title}
          </Title>
          {summary && !wide ? <span className="post-summary">{post.summary}</span> : null}
        </span>
      </Link>
    </li>
  );
}
