// @vitest-environment jsdom
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { citationStyles, readStyledTarget, styledTarget } from "@/lib/domain";
import { readCitations, readCslItems } from "@/lib/parse/bib";
import { cslJson, formatBibliography, paragraphOf } from "@/lib/parse/styles";

import { BROKEN_BIB } from "./corpus";

/**
 * A bibliography set in a citation style, and the same bibliography as
 * CSL-JSON.
 *
 * The reference bibliography is small and deliberately awkward: a name with a
 * particle, names with diacritics, a work with no Latin letters in its
 * author's name, and a title carrying the characters a typography check looks
 * for - a ligature as pdf.js emits it, typographic quotes, an em dash, a
 * non-breaking space before a unit and Greek letters. Each style's output is
 * kept as a snapshot: the style files are the published ones, and a refresh of
 * them shows up here as a diff somebody reads, rather than as a silent change
 * to every list a person downloads.
 */
const REFERENCE_BIB = `@article{smith2020,
  author = {Smith, John and M\u00fcller, J\u00f6rg and van der Berg, Anna},
  title = {Ligatures \ufb01t \u201cquotes\u201d \u2014 measured at 10\u00a0nm with \u03b1 and \u03b2},
  journal = {Nature},
  volume = {580},
  number = {7802},
  pages = {123--130},
  year = {2020},
  doi = {10.1038/s41586-020-2012-7}
}

@book{knuth1984,
  author = {Knuth, Donald E.},
  title = {Literate Programming},
  publisher = {Addison-Wesley},
  address = {Reading, MA},
  year = {1984}
}

@inproceedings{wang2021,
  author = {\u738b, \u5c0f\u660e},
  title = {Learning from small samples},
  booktitle = {Proceedings of the 38th International Conference on Machine Learning},
  pages = {1--9},
  year = {2021}
}
`;

/**
 * The characters that have to come out as themselves: from the first title, and
 * from the one author's name every style prints whole (MLA shortens three
 * authors to the first and "et al.", so Müller is checked in CSL-JSON instead).
 */
const VERBATIM = ["\ufb01", "\u2014", "\u00a0", "\u03b1", "\u03b2", "\u738b"];

describe("a bibliography set in a citation style", () => {
  it.each(citationStyles)("%s as plain text", async (style) => {
    const text = await formatBibliography(REFERENCE_BIB, style, "txt");

    expect(typeof text).toBe("string");
    expect(text).toMatchSnapshot();
  });

  it.each(citationStyles)(
    "%s keeps every entry and every special character",
    async (style) => {
      const text = String(await formatBibliography(REFERENCE_BIB, style, "txt"));

      // One line per entry, and nothing dropped: a list missing an entry is
      // found out when the entry is missing from the manuscript.
      expect(text.trimEnd().split("\n")).toHaveLength(3);
      for (const character of VERBATIM) expect(text).toContain(character);
      expect(text.endsWith("\n")).toBe(true);
    },
  );

  // Vancouver sets nothing in italics - the National Library of Medicine's
  // style is plain throughout - so it is the one style not asked about them.
  const italic = citationStyles.filter((style) => style !== "vancouver");

  it.each(italic)("%s as Word keeps the style's italics", async (style) => {
    const bytes = await formatBibliography(REFERENCE_BIB, style, "docx");
    expect(bytes).toBeInstanceOf(Uint8Array);

    const files = unzipSync(bytes as Uint8Array);
    const body = strFromU8(files["word/document.xml"] ?? new Uint8Array());

    expect(body).toMatch(/<w:i\b/);
    // One paragraph per entry, the number and the entry in the same one.
    expect(body).toContain("Literate Programming");
    expect(body).toContain("\ufb01");
    expect(body.match(/<w:p[ >]/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
  });

  it("puts a numbered entry's number and text in one paragraph", () => {
    const entry =
      '<div data-csl-entry-id="a" class="csl-entry">\n    <div class="csl-left-margin">[1]</div><div class="csl-right-inline">J. Smith, <i>Nature</i>.</div>\n  </div>';

    expect(paragraphOf(entry)).toBe("<p>[1] J. Smith, <i>Nature</i>.</p>");
  });

  it("refuses a file that does not read rather than setting half of it", async () => {
    await expect(formatBibliography(BROKEN_BIB, "apa", "txt")).rejects.toMatchObject({
      code: "BIB_CONVERT_FAILED",
    });
  });
});

describe("a bibliography as CSL-JSON", () => {
  it("holds every entry with its fields and its characters", () => {
    const items = JSON.parse(cslJson(REFERENCE_BIB)) as readonly Record<
      string,
      unknown
    >[];

    expect(items.map((item) => item["citation-key"])).toEqual([
      "smith2020",
      "knuth1984",
      "wang2021",
    ]);
    expect(items[0]?.["DOI"]).toBe("10.1038/s41586-020-2012-7");
    expect(items[0]?.["page"]).toBe("123-130");
    expect(JSON.stringify(items[0]?.["author"])).toContain("M\u00fcller");
    for (const character of ["\ufb01", "\u2014", "\u00a0", "\u03b1"]) {
      expect(String(items[0]?.["title"])).toContain(character);
    }
  });
});

describe("the spaces BibTeX does not know", () => {
  it("come through the reader as the characters they are", () => {
    // The reader folds whitespace inside a field into one space, which is right
    // for line breaks and wrong for a non-breaking, narrow or thin space typed
    // on purpose. RIS is read the same way, so it is asked about here too.
    const bib = `@misc{a,
  title = {10\u00a0nm, 1\u202f000 and J.\u2009R. with a
    line break},
  url = {https://example.org/a\u00a0b}
}`;
    const [item] = readCslItems(bib);

    expect(item?.["title"]).toBe(
      "10\u00a0nm, 1\u202f000 and J.\u2009R. with a line break",
    );
    expect(item?.["URL"]).toBe("https://example.org/a%C2%A0b");
    expect(readCitations(bib)[0]?.title).toContain("10\u00a0nm");
  });

  it("are left to the reader when the file already uses the private marks", () => {
    const bib = `@misc{a, title = {\u{f0000} and 10\u00a0nm}}`;
    expect(String(readCslItems(bib)[0]?.["title"])).toContain("\u{f0000}");
  });
});

describe("a formatted list in a download menu", () => {
  it("is named by its style and its file, and read back the same way", () => {
    expect(styledTarget("apa", "docx")).toBe("apa.docx");
    expect(readStyledTarget("vancouver.txt")).toEqual({
      style: "vancouver",
      extension: "txt",
    });
    // A bare extension is not a style, and neither is a style in a file the
    // list is not saved as.
    expect(readStyledTarget("txt")).toBeNull();
    expect(readStyledTarget("apa.pdf")).toBeNull();
    expect(readStyledTarget("harvard.docx")).toBeNull();
  });
});
