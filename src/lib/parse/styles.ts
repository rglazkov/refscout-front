import { plugins } from "@citation-js/core";
import "@citation-js/plugin-bibtex";
import "@citation-js/plugin-csl";

import { type CitationStyle, type StyledExtension } from "@/lib/domain";

import { assembleDocxFromHtml } from "./assemble";
import { readCslItems } from "./bib";
import englishTerms from "./csl/locales-en-US.xml";

/**
 * A bibliography set in a citation style, and a bibliography handed over as
 * CSL-JSON.
 *
 * Both are conversions: the entries are read by citation-js and written out
 * again, so the person gets their bibliography in another shape rather than
 * their file. The setting itself is done by citeproc - the engine Zotero and
 * Mendeley use - with the style files the style authors publish, kept in
 * `./csl` exactly as published. No rule of any style is written here.
 *
 * The styles and the engine arrive with the first press on a style and never
 * with the page: this module is reached through `import()` inside the worker,
 * and each style file through an `import()` of its own, so choosing APA does
 * not download Chicago.
 */
const STYLE_FILES: Readonly<Record<CitationStyle, () => Promise<{ default: string }>>> = {
  apa: () => import("./csl/apa.csl"),
  ieee: () => import("./csl/ieee.csl"),
  // Vancouver is the name people use for the National Library of Medicine's
  // style, and the NLM file is the one the Vancouver style is published as.
  vancouver: () => import("./csl/nlm-citation-sequence.csl"),
  // The bibliography of the notes-and-bibliography system: the one a Chicago
  // thesis ends with.
  chicago: () => import("./csl/chicago-notes-bibliography.csl"),
  mla: () => import("./csl/modern-language-association.csl"),
};

/** The language the styles' own words come in: "and", "et al.", "edited by". */
const LANG = "en-US";

/** Our name for a style in citation-js's register, apart from the ones it ships. */
function templateName(style: CitationStyle): string {
  return `refscout-${style}`;
}

const csl = plugins.config.get("@csl");

/**
 * The terms come from the file in `./csl` rather than from the copy the plugin
 * ships, so the styles and the words they ask for are always the same release.
 */
csl.locales.add(LANG, englishTerms);

async function ensureStyle(style: CitationStyle): Promise<string> {
  const name = templateName(style);
  if (!csl.styles.has(name)) {
    const file = await STYLE_FILES[style]();
    csl.styles.add(name, file.default);
  }
  return name;
}

/**
 * The bibliography set in a style, as the file it is saved as: Word, which
 * keeps the italics and small capitals the style asks for, or plain text.
 *
 * Every entry is set, and the style decides their order - alphabetical in APA,
 * Chicago and MLA, the order of the file in IEEE and Vancouver, where a number
 * is the order of first citation. The characters of the entries are carried as
 * they were read: a ligature, a typographic quote, a dash or a Greek letter
 * comes out as itself.
 */
export async function formatBibliography(
  text: string,
  style: CitationStyle,
  extension: StyledExtension,
): Promise<string | Uint8Array<ArrayBuffer>> {
  const items = readCslItems(text).map(keepLigatures);
  const template = await ensureStyle(style);

  if (extension === "txt") {
    const set = plugins.output.format("bibliography", items, {
      template,
      lang: LANG,
      format: "text",
    });
    const body = typeof set === "string" ? set.replace(/\n+$/, "") : "";
    return body === "" ? "" : `${body}\n`;
  }

  const entries = plugins.output.format("bibliography", items, {
    template,
    lang: LANG,
    format: "html",
    asEntryArray: true,
  }) as readonly (readonly [string, string])[];
  return assembleDocxFromHtml(entries.map(([, html]) => paragraphOf(html)).join(""));
}

/**
 * A ligature kept as the one character it is.
 *
 * Styles that set titles in title case upper-case the first letter of a word,
 * and the upper case of `ﬁ` is the two letters `FI` - so a title copied out of
 * a PDF would come back with a different character in it. citeproc leaves the
 * case of anything inside a `nocase` span alone, so every ligature is put in
 * one. Addresses and identifiers are left as they are: no style changes their
 * case, and markup inside them would be printed.
 */
const LIGATURE = /[\ufb00-\ufb06]/gu;
const UNTOUCHED = new Set(["id", "citation-key", "DOI", "URL", "ISBN", "ISSN", "type"]);

function keepLigatures(item: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(item).map(([key, value]) => [
      key,
      typeof value === "string" && !UNTOUCHED.has(key)
        ? value.replace(LIGATURE, (ligature) => `<span class="nocase">${ligature}</span>`)
        : value,
    ]),
  );
}

/**
 * The entries as CSL-JSON, the format Zotero, Mendeley and every CSL processor
 * import. Indented, because a person opens this file to look at it as often as
 * a program does.
 */
export function cslJson(text: string): string {
  return `${JSON.stringify(readCslItems(text), null, 2)}\n`;
}

/**
 * One entry as one Word paragraph.
 *
 * citeproc wraps an entry in a block, and a numbered style puts the number and
 * the entry in two blocks of their own so a page can align them in columns. A
 * Word assembler makes a paragraph of every block, which would leave each
 * number alone on a line above its entry, so the blocks become one paragraph:
 * the number, a space, the entry. The markup taken apart here is citeproc's
 * own - the entry's text reaches this point already escaped, so nothing in it
 * can look like a block.
 */
export function paragraphOf(entry: string): string {
  const inner = entry
    .trim()
    .replace(/^<div\b[^>]*>/, "")
    .replace(/<\/div>$/, "")
    .replace(
      /<div class="csl-left-margin">([\s\S]*?)<\/div>\s*<div class="csl-right-inline">([\s\S]*?)<\/div>/,
      "$1 $2",
    )
    .replace(/<div\b[^>]*>/g, "")
    .replace(/<\/div>/g, " ")
    .trim();
  return `<p>${inner}</p>`;
}
