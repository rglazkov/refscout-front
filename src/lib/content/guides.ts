import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { defaultLocale, type Locale } from "@/lib/i18n";

import {
  type Cover,
  coverSchema,
  type CoverTone,
  nextTone,
  resolveCover,
} from "./covers";
import { parseFrontmatter } from "./frontmatter";

/**
 * A blog post is a file: `content/{locale}/guides/{slug}.mdx`. The folder keeps
 * the old site's name, so every address a post had there is still its address.
 *
 * A post exists in a language when its file does. A language without the file
 * simply does not list the post, which is how an untranslated post stays out of
 * that language rather than showing up in the wrong one.
 */
const CONTENT_ROOT = join(process.cwd(), "content");

/**
 * A day, as YYYY-MM-DD. Written bare in the front matter, a date is read by YAML
 * and by TOML as a date rather than as text, so either shape is accepted and the
 * day is what is kept.
 */
const day = z.preprocess(
  (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : value),
  z.iso.date(),
);

/** A quotation longer than this no longer fits a cover at a size worth reading. */
const QUOTE_CHARS = 90;

/**
 * What the file of a post says about it. Strict, so that a misspelt field is
 * named in the error instead of being silently ignored: the person who wrote
 * the file finds out from the build rather than from the published page.
 */
const guideFrontmatterSchema = z.strictObject({
  title: z.string().min(1),
  /** One line under the title in lists, and the description in search results. */
  summary: z.string().min(1),
  /** The day the post was published, as YYYY-MM-DD. */
  date: day,
  /** The day the post was last revised, when it was. */
  updated: day.optional(),
  /** What the post is about. The first is the topic shown beside the date. */
  tags: z.array(z.string().min(1)).optional(),
  cover: coverSchema.optional(),
  /**
   * A line from the post that stands in place of the sign on its cover, with
   * its own quotation marks. Words inside `<em>` are underlined in pencil.
   */
  quote: z.string().min(1).max(QUOTE_CHARS).optional(),
});

export type Guide = {
  readonly slug: string;
  readonly path: string;
  readonly title: string;
  readonly summary: string;
  readonly date: string;
  readonly updated?: string;
  readonly tags: readonly string[];
  /** How long the text takes to read, in whole minutes and never less than one. */
  readonly minutes: number;
  readonly cover: Cover;
  readonly quote?: string;
};

/** The pace of an adult reading prose on a screen, in words a minute. */
const WORDS_PER_MINUTE = 200;

function readingMinutes(text: string): number {
  const words = text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export function guidePath(slug: string): string {
  return `/guides/${slug}/`;
}

/** Lower-case Latin letters, digits and single hyphens: the name is an address. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * The address a file name gives its post. A name that cannot be one is refused
 * with how to name it instead: skipped, the post would simply never appear.
 */
function slugOf(file: string, where: string): string {
  const slug = file.replace(/\.mdx$/, "");
  if (slug === file || !SLUG.test(slug)) {
    throw new Error(
      `The file name of ${where} cannot be an address. Name it with lower-case Latin letters, digits and hyphens and end it with .mdx, as in check-your-references.mdx.`,
    );
  }
  return slug;
}

function guidesDir(locale: Locale, root: string): string {
  return join(root, locale, "guides");
}

/**
 * Every post in a language, newest first. `root` is the content folder, and it
 * is a parameter for the tests alone: the site reads the one in the repository.
 */
export function listGuides(
  locale: Locale = defaultLocale,
  root: string = CONTENT_ROOT,
): readonly Guide[] {
  let files: string[];
  try {
    files = readdirSync(guidesDir(locale, root)).filter((file) => /\.mdx?$/i.test(file));
  } catch {
    return [];
  }

  const posts = files
    .map((file) => {
      const where = `${locale}/guides/${file}`;
      const slug = slugOf(file, where);
      const { data, content } = parseFrontmatter(
        readFileSync(join(guidesDir(locale, root), file), "utf8"),
        guideFrontmatterSchema,
        where,
      );
      return { slug, data, content };
    })
    .sort(
      (first, second) =>
        second.data.date.localeCompare(first.data.date) ||
        first.slug.localeCompare(second.slug),
    );

  // A post that names no ground takes the one after the ground of the post
  // before it, so two neighbours never share one by accident. Counted from the
  // oldest, a new post changes nothing about the covers already published.
  const tones = new Map<string, CoverTone>();
  let previous: CoverTone | undefined;
  for (const { slug, data } of [...posts].reverse()) {
    previous = data.cover?.tone ?? nextTone(previous);
    tones.set(slug, previous);
  }

  return posts.map(({ slug, data, content }) => ({
    slug,
    path: guidePath(slug),
    title: data.title,
    summary: data.summary,
    date: data.date,
    tags: data.tags ?? [],
    minutes: readingMinutes(content),
    cover: resolveCover(data.cover, data.title, tones.get(slug) ?? nextTone(undefined)),
    ...(data.updated === undefined ? {} : { updated: data.updated }),
    ...(data.quote === undefined ? {} : { quote: data.quote }),
  }));
}

export function findGuide(
  slug: string,
  locale: Locale = defaultLocale,
): Guide | undefined {
  return listGuides(locale).find((guide) => guide.slug === slug);
}

/**
 * What to read after a post: the ones published before it, and past the oldest
 * the newest again, so that the end of every post leads somewhere.
 */
export function guidesAfter(
  slug: string,
  count: number,
  locale: Locale = defaultLocale,
): readonly Guide[] {
  const posts = listGuides(locale);
  const at = posts.findIndex((post) => post.slug === slug);
  return [...posts.slice(at + 1), ...posts.slice(0, Math.max(at, 0))].slice(0, count);
}
