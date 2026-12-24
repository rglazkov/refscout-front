import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { PostCard } from "@/components/marketing/post-card";
import { Button } from "@/components/ui/button";
import { listGuides } from "@/lib/content/guides";
import { richTags, type Locale } from "@/lib/i18n";
import { localizedPath } from "@/lib/seo";

const HEADING_ID = "blog-strip-title";

/** How many of the newest posts the home page shows. */
const SHOWN = 3;

/**
 * The newest posts of the blog on the home page: the latest one large, the two
 * before it beside it, and the way to the rest. A language with no posts yet
 * shows no strip, rather than a heading over nothing and a link to an empty
 * list.
 */
export async function BlogStrip({ locale }: { readonly locale: Locale }) {
  const posts = listGuides(locale).slice(0, SHOWN);
  if (posts.length === 0) return null;

  const t = await getTranslations("workspace.blog");

  return (
    <section aria-labelledby={HEADING_ID} className="px-3 pt-16">
      <div className="flex items-center gap-4">
        <h2
          id={HEADING_ID}
          className="font-serif text-2xl leading-[1.08] font-semibold tracking-display nav:text-3xl"
        >
          {t.rich("title", richTags)}
        </h2>
        <Button asChild variant="tonal" className="ml-auto">
          <Link href={localizedPath("/guides/", locale)}>{t("all")}</Link>
        </Button>
      </div>

      <ul className="posts-strip mt-6">
        {posts.map((post, index) => (
          <PostCard
            key={post.slug}
            post={post}
            locale={locale}
            as="h3"
            lead={index === 0}
            summary={index === 0}
          />
        ))}
      </ul>
    </section>
  );
}
