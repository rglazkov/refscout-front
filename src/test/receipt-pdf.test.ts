import { readFileSync } from "node:fs";

import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { type FaceBytes, type Role } from "@/lib/export/pdf";
import { renderReceiptPdf } from "@/lib/export/pdf/receipt";
import { type ReceiptDoc, type ReceiptEntry } from "@/lib/export/receipt";

/**
 * The verification receipt as the person receives it: a PDF written from the
 * faces the worker builds in, and read back with the reader the product parses
 * PDFs with. What matters about it is what is inside - every entry, every
 * source and what it said, the entry's own characters - and that it names no
 * document anywhere.
 */
const FACE_IMPORT = /import (\w+) from "[^"]*(\/fonts\/pdf\/[^"]+\.ttf)"/g;

const fonts: FaceBytes = Object.fromEntries(
  [...readFileSync("src/workers/report.worker.ts", "utf8").matchAll(FACE_IMPORT)].map(
    (match) => [
      match[1] as Role,
      new Uint8Array(readFileSync(`public${match[2] ?? ""}`)),
    ],
  ),
) as FaceBytes;

function entry(text: string, overrides: Partial<ReceiptEntry> = {}): ReceiptEntry {
  return {
    verdict: "Verified",
    note: null,
    tone: "ok",
    text,
    face: "serif",
    doi: "10.5555/example",
    sources: [
      {
        name: "Crossref",
        answer: "found",
        url: "https://api.crossref.org/works/10.5555/x",
      },
      { name: "OpenAlex", answer: "did not answer", url: null },
    ],
    openCopy: null,
    ...overrides,
  };
}

function receipt(
  entries: readonly ReceiptEntry[],
  verifyUrl: string | null = null,
): ReceiptDoc {
  return {
    title: "Verification receipt",
    brand: { name: "Brand", url: "https://example.test" },
    checked: { label: "Checked", value: "21 December 2026 at 14:03" },
    code: { label: "Check code", value: "RS-7K2Q-9XM4" },
    counts: `${String(entries.length)} references checked: ${String(entries.length)} verified`,
    verifyUrl,
    entries,
    labels: {
      doi: "DOI",
      openCopy: "Open copy",
      runningHead: "Verification receipt · RS-7K2Q-9XM4",
      pageNumbers: "page {page} of {total}",
    },
  };
}

async function readBack(bytes: Uint8Array): Promise<{ pages: string[] }> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const file = await getDocument({ data: new Uint8Array(bytes), useSystemFonts: false })
    .promise;
  const pages: string[] = [];
  for (let number = 1; number <= file.numPages; number += 1) {
    const page = await file.getPage(number);
    const content = await page.getTextContent();
    pages.push(content.items.map((item) => ("str" in item ? item.str : "")).join("\n"));
  }
  return { pages };
}

/** Every address the file links to, from the link annotations on its pages. */
async function linksOf(bytes: Uint8Array): Promise<readonly string[]> {
  const file = await PDFDocument.load(bytes);
  const links: string[] = [];
  for (const page of file.getPages()) {
    const annots = page.node.lookupMaybe(PDFName.of("Annots"), PDFArray);
    if (annots === undefined) continue;
    for (let index = 0; index < annots.size(); index += 1) {
      const annot = annots.lookup(index, PDFDict);
      const action = annot.lookupMaybe(PDFName.of("A"), PDFDict);
      const uri = action?.lookupMaybe(PDFName.of("URI"), PDFString);
      if (uri !== undefined) links.push(uri.decodeText());
    }
  }
  return links;
}

describe("the verification receipt comes out as a PDF", { timeout: 60_000 }, () => {
  it("names the check, every entry and every source asked", async () => {
    const bytes = await renderReceiptPdf({
      receipt: receipt([
        entry("Smith, J. (2019). Attention_is {all} you need*. Journal [3], 1–9."),
        entry("smith2019attention", {
          verdict: "Retracted",
          tone: "critical",
          face: "mono",
          doi: null,
        }),
      ]),
      fonts,
      producer: "Test",
    });
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    const text = (await readBack(bytes)).pages.join("\n");
    expect(text).toContain("Verification receipt");
    expect(text).toContain("RS-7K2Q-9XM4");
    expect(text).toContain(
      "Smith, J. (2019). Attention_is {all} you need*. Journal [3], 1–9.",
    );
    expect(text).toContain("smith2019attention");
    expect(text).toContain("RETRACTED");
    expect(text).toContain("Crossref");
    expect(text).toContain("did not answer");
  });

  it("carries the whole sentence of a note under the verdict", async () => {
    const bytes = await renderReceiptPdf({
      receipt: receipt([
        entry("An entry", {
          verdict: "Preprint year",
          note: "If you cite the preprint, use the year 2015.",
        }),
      ]),
      fonts,
      producer: "Test",
    });
    const text = (await readBack(bytes)).pages.join("\n");
    expect(text).toContain("PREPRINT YEAR");
    expect(text).toContain("If you cite the preprint, use the year 2015.");
  });

  it("carries only its title in the file's properties", async () => {
    const bytes = await renderReceiptPdf({
      receipt: receipt([entry("An entry")]),
      fonts,
      producer: "Test",
    });
    const file = await PDFDocument.load(bytes);
    expect(file.getTitle()).toBe("Verification receipt");
    expect(file.getSubject()).toBeUndefined();
    expect(file.getKeywords()).toBeUndefined();
  });

  it("links the site, the DOI and the record of every source that found the work", async () => {
    const links = await linksOf(
      await renderReceiptPdf({
        receipt: receipt([
          entry("An entry", { openCopy: "https://example.org/free.pdf" }),
        ]),
        fonts,
        producer: "Test",
      }),
    );
    expect(links).toContain("https://example.test");
    expect(links).toContain("https://doi.org/10.5555/example");
    expect(links).toContain("https://api.crossref.org/works/10.5555/x");
    expect(links).toContain("https://example.org/free.pdf");
  });

  it("carries the signed address as a QR code when the check came with one", async () => {
    const url = "https://example.test/check-report.html#s=eyJpZCI6IlJTIn0.0a1b2c3d";
    const before = await renderReceiptPdf({
      receipt: receipt([entry("An entry")]),
      fonts,
      producer: "Test",
    });
    const after = await renderReceiptPdf({
      receipt: receipt([entry("An entry")], url),
      fonts,
      producer: "Test",
    });
    expect((await readBack(before)).pages.join("\n")).not.toContain("check-report");
    // The page is printed under the code; the token is for the scanner alone.
    const printed = (await readBack(after)).pages.join("\n");
    expect(printed).toContain("example.test/check-report.html");
    expect(printed).not.toContain("#s=");
    expect(await linksOf(after)).toContain(url);
    expect(await linksOf(before)).not.toContain(url);
  });

  it("carries a dissertation's bibliography whole, across pages with a running head", async () => {
    const entries = Array.from({ length: 600 }, (_, index) =>
      entry(
        `Author ${String(index)}, A. (2020). Title number ${String(index)}. Journal.`,
      ),
    );
    const { pages } = await readBack(
      await renderReceiptPdf({ receipt: receipt(entries), fonts, producer: "Test" }),
    );
    expect(pages.length).toBeGreaterThan(10);
    const text = pages.join("\n");
    for (let index = 0; index < 600; index += 1) {
      expect(text).toContain(`Title number ${String(index)}.`);
    }
    expect(pages[1]).toContain("Verification receipt · RS-7K2Q-9XM4");
    expect(pages[0]).not.toContain("Verification receipt · RS-7K2Q-9XM4");
  });
});
