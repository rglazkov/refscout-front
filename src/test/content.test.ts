import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { readFileSync } from "node:fs";

import { z } from "zod";

import { listFeatures } from "@/lib/content/features";
import { guidesAfter, listGuides } from "@/lib/content/guides";
import { parseFrontmatter } from "@/lib/content/frontmatter";
import {
  contentFilePath,
  contentNameFor,
  loadPageBody,
  readPageFrontmatter,
} from "@/lib/content/pages";
import { defaultLocale, locales } from "@/lib/i18n";
import { routes } from "@/lib/seo";

/** Every page file of a locale: paths relative to content/{locale}/ without the extension. */
function pageFiles(locale: string): string[] {
  const root = join(process.cwd(), "content", locale);
  const found: string[] = [];

  function walk(dir: string, prefix: string): void {
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        walk(full, `${prefix}${entry}/`);
      } else if (/\.mdx?$/.test(entry)) {
        found.push(`${prefix}${entry.replace(/\.mdx?$/, "")}`);
      }
    }
  }

  walk(root, "");
  return found;
}

describe("pages", () => {
  it("every file corresponds to a page that exists", () => {
    // A file no address answers to is text that was written and then lost: it
    // sits in the repository unpublished, with nothing to make that visible.
    for (const locale of locales) {
      const known = new Set([
        ...routes.map((route) => contentNameFor(route.path)),
        ...listFeatures(locale).map((feature) => contentNameFor(feature.path)),
        ...listGuides(locale).map((guide) => contentNameFor(guide.path)),
      ]);
      const orphans = pageFiles(locale).filter((name) => !known.has(name));
      expect(orphans).toEqual([]);
    }
  });

  it("a page without a file has no body and says the text is being prepared", async () => {
    await expect(loadPageBody("features/no-such-check")).resolves.toBeNull();
  });

  it("the page front matter has the right shape", () => {
    for (const locale of locales) {
      for (const name of pageFiles(locale)) {
        expect(() => readPageFrontmatter(name, locale)).not.toThrow();
      }
    }
  });
});

describe("checks", () => {
  it("the front matter of every file has the right shape", () => {
    for (const locale of locales) {
      expect(() => listFeatures(locale)).not.toThrow();
    }
  });

  it("each one has a name and a line for its card", () => {
    // The card is drawn from the file rather than from the dictionary: without
    // these two fields it would be an empty frame linking nowhere.
    for (const feature of listFeatures(defaultLocale)) {
      expect(feature.name.length).toBeGreaterThan(0);
      expect(feature.summary.length).toBeGreaterThan(0);
    }
  });

  it("the addresses are unique and the order is set", () => {
    const features = listFeatures(defaultLocale);
    const ids = features.map((feature) => feature.id);
    expect(ids).toEqual([...new Set(ids)]);
    expect(features.map((feature) => feature.order)).toEqual(
      [...features.map((feature) => feature.order)].sort((a, b) => a - b),
    );
  });

  it("a page about a part of a check names a check that has a page", () => {
    const features = listFeatures(defaultLocale);
    const checks = new Set(
      features.filter((feature) => feature.check === feature.id).map((f) => f.id),
    );
    for (const feature of features) expect(checks).toContain(feature.check);
  });
});

/** The internal links of a text, both markdown-style and via href. */
function internalLinks(source: string): string[] {
  const markdown = [...source.matchAll(/\]\((\/[^)\s]*)\)/g)].map(
    (match) => match[1] ?? "",
  );
  const href = [...source.matchAll(/href="(\/[^"]*)"/g)].map((match) => match[1] ?? "");
  return [...markdown, ...href].map((link) => link.split("#")[0] ?? "").filter(Boolean);
}

describe("links inside the texts", () => {
  it("point at pages that exist", () => {
    // This answers "how do I remove one": the file is deleted in a single move,
    // and everything that linked to it stops being a silent error and turns red.
    // The posts are pages too: a check's text may point at a post, and a post
    // at a check or at another post, and every such link is checked here.
    const known = new Set<string>([
      ...routes.map((route) => route.path),
      ...listFeatures(defaultLocale).map((feature) => feature.path),
      ...listGuides(defaultLocale).map((guide) => guide.path),
    ]);

    const broken: string[] = [];
    for (const locale of locales) {
      const files = pageFiles(locale).map((name) => ({
        where: `${locale}/${name}.mdx`,
        file: contentFilePath(name, locale),
      }));

      for (const { where, file } of files) {
        for (const link of internalLinks(readFileSync(file, "utf8"))) {
          if (!known.has(link)) broken.push(`${where} -> ${link}`);
        }
      }
    }

    expect(broken).toEqual([]);
  });
});

describe("front matter", () => {
  // Two delimiters, one result: whichever language the block is written in, the
  // page ends up with the same fields and the same text under them.
  const schema = z.object({ title: z.string(), draft: z.boolean().optional() });

  const yamlBlock = `---
title: A page
draft: true
---
The text.
`;

  const tomlBlock = `+++
title = "A page"
draft = true
+++
The text.
`;

  it("reads a YAML block", () => {
    const { data, content } = parseFrontmatter(yamlBlock, schema, "example.mdx");

    expect(data).toEqual({ title: "A page", draft: true });
    expect(content.trim()).toBe("The text.");
  });

  it("reads a TOML block", () => {
    const { data, content } = parseFrontmatter(tomlBlock, schema, "example.mdx");

    expect(data).toEqual({ title: "A page", draft: true });
    expect(content.trim()).toBe("The text.");
  });

  it("names the file and the trap of the language when a block does not parse", () => {
    // The message is read by whoever wrote the text, so it has to say which file
    // broke and what to try, rather than only that a parser was unhappy.
    const brokenToml = `+++
title = A page
+++
`;
    const brokenYaml = `---
title: A page: with a colon
---
`;

    expect(() => parseFrontmatter(brokenToml, schema, "example.mdx")).toThrow(
      /example\.mdx[\s\S]*TOML wants quotes/,
    );
    expect(() => parseFrontmatter(brokenYaml, schema, "example.mdx")).toThrow(
      /example\.mdx[\s\S]*put the string in quotes/,
    );
  });
});

describe("the blog", () => {
  /** A content folder of its own, so the posts asked about are known. */
  function folder(posts: Record<string, Record<string, string>>): string {
    const root = mkdtempSync(join(tmpdir(), "refscout-guides-"));
    for (const [locale, files] of Object.entries(posts)) {
      mkdirSync(join(root, locale, "guides"), { recursive: true });
      for (const [name, text] of Object.entries(files)) {
        writeFileSync(join(root, locale, "guides", name), text);
      }
    }
    return root;
  }

  it("lists the posts of a language newest first, with a bare date read as a day", () => {
    const root = folder({
      en: {
        "older.mdx": `---\ntitle: Older\nsummary: One line.\ndate: 2026-10-30\n---\nText.\n`,
        "newer.mdx": `+++\ntitle = "Newer"\nsummary = "One line."\ndate = 2026-12-02\nupdated = 2026-12-10\n+++\nText.\n`,
      },
    });
    try {
      const posts = listGuides("en", root);
      expect(posts.map((post) => post.slug)).toEqual(["newer", "older"]);
      expect(posts[0]).toMatchObject({
        path: "/guides/newer/",
        date: "2026-12-02",
        updated: "2026-12-10",
      });
      expect(posts[1]?.date).toBe("2026-10-30");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("has no posts in a language whose folder does not hold them", () => {
    const root = folder({ en: {} });
    try {
      expect(listGuides("en", root)).toEqual([]);
      expect(listGuides("en", join(root, "nowhere"))).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  /** The posts of a folder holding these files, and the folder gone afterwards. */
  function published(files: Record<string, string>) {
    const root = folder({ en: files });
    try {
      return listGuides("en", root);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  const post = (date: string, extra = "") =>
    `---\ntitle: “Why” it works\nsummary: One line.\ndate: ${date}\n${extra}---\nText.\n`;

  it("the template is a post as it stands", () => {
    // The person who fills it in starts from something that publishes, so
    // whatever goes wrong afterwards is about what they changed.
    const template = readFileSync("content/post-template.mdx", "utf8");
    const [only] = published({ "from-the-template.mdx": template });
    expect(only?.title).toBeTruthy();
    expect(only?.cover.sign.length).toBeGreaterThan(0);
  });

  it("a post that says nothing about its cover gets one", () => {
    const [only] = published({ "bare.mdx": post("2026-01-01") });
    expect(only?.cover).toEqual({ sign: ["W"], mark: "underline", tone: "peach" });
    expect(only?.minutes).toBe(1);
  });

  it("a new post leaves the covers of the published ones as they were", () => {
    const files = { "a.mdx": post("2026-01-01"), "b.mdx": post("2026-01-02") };
    const tones = (posts: ReturnType<typeof published>) =>
      Object.fromEntries(posts.map(({ slug, cover }) => [slug, cover.tone]));

    const before = tones(published(files));
    const after = tones(published({ ...files, "c.mdx": post("2026-01-03") }));
    expect(after).toMatchObject(before);
    expect(new Set(Object.values(after)).size).toBe(3);
  });

  it("reads one sign or a list of them, and the time from the text", () => {
    const [second, first] = published({
      "one.mdx": post("2026-01-01", 'cover:\n  sign: "[?]"\n  note: real?\n'),
      "two.mdx":
        post("2026-01-02", 'cover:\n  sign: ["[1]", "[2]"]\n') + "word ".repeat(600),
    });
    expect(first?.cover).toMatchObject({ sign: ["[?]"], note: "real?", mark: "insert" });
    expect(second?.cover.sign).toEqual(["[1]", "[2]"]);
    expect(second?.minutes).toBe(3);
  });

  it.each([
    ["a misspelt field", "good-name.mdx", "covr: x\n", /good-name\.mdx[\s\S]*covr/],
    ["a mark that is not one", "x.mdx", "cover:\n  sign: A\n  mark: star\n", /mark/],
    ["a sign that is a word", "x.mdx", "cover:\n  sign: Bibliography\n", /sign/],
    ["a name with spaces", "My post.mdx", "", /My post\.mdx[\s\S]*address/],
    ["another extension", "post.md", "", /post\.md[\s\S]*\.mdx/],
  ])("refuses %s and names it", (_what, name, extra, message) => {
    expect(() => published({ [name]: post("2026-01-01", extra) })).toThrow(message);
  });

  it("every post is followed by others, and never by itself", () => {
    const posts = listGuides();
    for (const { slug } of posts) {
      const next = guidesAfter(slug, 3).map((other) => other.slug);
      expect(next).not.toContain(slug);
      expect(new Set(next).size).toBe(Math.min(3, posts.length - 1));
    }
  });

  it("names the file when a post's front matter is missing a field", () => {
    const root = folder({
      en: { "broken.mdx": `---\ntitle: No date\nsummary: x\n---\n` },
    });
    try {
      expect(() => listGuides("en", root)).toThrow(/en\/guides\/broken\.mdx[\s\S]*date/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
