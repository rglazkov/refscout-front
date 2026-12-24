import { absoluteUrl, site } from "@/lib/brand";
import { listFeatures } from "@/lib/content/features";
import { listGuides } from "@/lib/content/guides";
import { defaultLocale, unaccented } from "@/lib/i18n";

/**
 * `/llms.txt`: what the product is, what it costs and where its pages are, for
 * an assistant that was asked about it and reads one file rather than the site.
 *
 * The checks and the posts are read from the files their pages are built from,
 * so a page added or removed is added or removed here as well.
 */

/** Addresses are the canonical ones: the default language, without a prefix. */
const link = (title: string, path: string, note?: string) =>
  `- [${title}](${absoluteUrl(path)})${note === undefined ? "" : `: ${note}`}`;

export function llmsText(): string {
  const name = site.name;
  const features = listFeatures(defaultLocale);

  return [
    `# ${name}`,
    "",
    `> ${name} checks a manuscript and its references before submission. It looks references up in live scholarly databases and finds real papers - it does not invent references. Operated by ${site.legalEntity}, ${site.legalCountry}. Free during its beta.`,
    "",
    `## What ${name} does`,
    "",
    ...features.map((feature) => link(feature.name, feature.path, feature.summary)),
    "",
    "## Key facts",
    "",
    "- No AI model is used in the reference check: each reference is compared with records from Crossref, DataCite, arXiv, OpenAlex, Semantic Scholar and other databases.",
    "- “Not found” does not prove that a reference is fake: books, reports, theses and older papers are often missing from these databases.",
    "- The checks are writing aids, not guarantees of correctness or of acceptance. Authors remain responsible for verifying results.",
    "- Manuscript text is not stored after the check.",
    "- Pricing: everything is free during the beta, with daily limits. Reference checks, retraction checks, DOI lookup, BibCheck, Glossary, DiffChecker, Scout and the MCP server stay free. The full details of Full Check, and AI features such as Cite above a small free amount, will cost money later; prices will be shown before any charge.",
    "",
    "## For AI assistants (MCP)",
    "",
    `- Free remote MCP server at ${site.mcpServer} (Streamable HTTP, no sign-in, nothing to install). It verifies reference lists and BibTeX, finds citations that are in no registry, mistyped or retracted, returns exact DOI metadata and formats citations.`,
    link("How to connect it", "/mcp/"),
    "",
    "## Blog",
    "",
    ...listGuides(defaultLocale).map((post) =>
      link(unaccented(post.title), post.path, post.summary),
    ),
    "",
    "## Pages",
    "",
    link("Home", "/"),
    link("All tools", "/features/"),
    link("Pricing", "/pricing/"),
    link(
      "AI-use disclosure",
      "/ai-use/",
      "Where a language model works, and a form that writes an author's own disclosure statement.",
    ),
    link("Privacy Policy", "/privacy/"),
    link("Terms of Service", "/terms/"),
    "",
  ].join("\n");
}
