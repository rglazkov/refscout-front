import { beforeEach, describe, expect, it } from "vitest";

import { projectAnchor, resolveAnchors } from "@/lib/anchor";
import {
  buildSubmission,
  docRegistry,
  editedSinceSent,
  keepPrivateFields,
  privateFieldNames,
  returnPrivateFields,
  sha256Hex,
  snapshotOf,
  withholdPrivateFields,
} from "@/lib/docs";
import { asCpOffset, type BufferItem, defaultOptions } from "@/lib/domain";

/**
 * What a reference manager writes about the person stays in the browser, and
 * nothing else about the bibliography changes: not the offsets of an answer,
 * and not the file the person takes away.
 */
const BIB = `@article{he2016,
  title = {Deep {Residual} Learning},
  file = {:C\\:\\\\Users\\\\someone\\\\he.pdf:PDF},
  doi = {10.1109/cvpr.2016.90},
  Abstract = "A set \\{1, 2\\} of {"}layers{"} 😀,
    on two lines",
  year = 2016,
  owner = someone # {, too},
}

@book{knuth,
  groups = {Reading list},
  title = {The Art},
  comment = {ask about this}
}
`;

const LIBRARY = `@article{x,
  title = {T},
  annote = {secret remark},
  Bdsk-File-1 = {c2VjcmV0/secret+1==},
  Bdsk-File-12 = {secret two},
  Bdsk-Url-1 = {https://doi.org/10.1/x},
}

@comment{checked by hand}

@Comment{jabref-meta: fileDirectory-someone-PC:C:\\\\secret\\\\papers;}

@Comment{jabref-meta: grouping:
0 AllEntriesGroup:;
1 StaticGroup:secret plans\\;0\\;1\\;;
}

@book{y, title = {U}}
`;

const SECRETS = ["someone", "he.pdf", "layers", "two lines", "Reading list", "ask about"];

describe("what is sent", () => {
  it("holds none of the private values and all of the others", () => {
    const sent = withholdPrivateFields(BIB);
    for (const secret of SECRETS) expect(sent).not.toContain(secret);
    expect(sent).not.toMatch(/\b(file|owner|groups|comment|abstract)\b/i);
    for (const kept of [
      "title = {Deep {Residual} Learning},",
      "doi = {10.1109/cvpr.2016.90},",
      "year = 2016,",
      "title = {The Art},",
    ]) {
      expect(sent).toContain(kept);
    }
  });

  it("is as long as the document, line for line", () => {
    const sent = withholdPrivateFields(BIB);
    expect(sent).toHaveLength(BIB.length);
    expect(sent.split("\n").map((line) => line.length)).toEqual(
      BIB.split("\n").map((line) => line.length),
    );
    expect(sent.indexOf("@book")).toBe(BIB.indexOf("@book"));
  });

  it("is the document itself when there is nothing private in it", () => {
    const plain = "@misc{a, title = {A file = of comments}, year = {2020}}";
    expect(withholdPrivateFields(plain)).toBe(plain);
    const prose = "Set file = {x} and write to me@home (abstract = none).\n";
    expect(withholdPrivateFields(prose)).toBe(prose);
  });

  it.each([
    ["a Windows folder", "@a{k, file = {C:\\secret\\}, title = {T}}\n@b{l, title = {U}}"],
    [
      "a lone escaped brace",
      "@a{k,\n abstract = {secret \\{ },\n title = {T}\n}\n\n@b{l,\n title = {U}\n}",
    ],
    [
      "a value that never closes",
      "@a{k,\n file = {secret,\n title = {T}\n}\n\n@b{l,\n title = {U}\n}",
    ],
    ["a missing comma", "@a{k,\n file = {secret}\n title = {T}\n}\n@b{l, title = {U}}"],
    ["parentheses", "@a(k, file = {secret}, title = {T})\n@b{l, title = {U}}"],
    [
      "an entry commented out",
      "@comment{@a{k, file = {secret}, title = {T}}}\n@b{l, title = {U}}",
    ],
    ["no key", "@a{file = {secret}, title = {T}}\n@b{l, title = {U}}"],
    [
      "a stray word",
      "@a{k,\n oops\n file = {secret},\n title = {T}\n}\n@b{l, title = {U}}",
    ],
  ])("keeps the value back and the rest whole in %s", (_name, text) => {
    const sent = withholdPrivateFields(text);
    expect(sent).not.toContain("secret");
    expect(sent).toContain("title = {T}");
    expect(sent).toContain("title = {U}");
    expect(sent).toHaveLength(text.length);
  });

  it("keeps back BibDesk's files, notes and JabRef's library settings", () => {
    const sent = withholdPrivateFields(LIBRARY);
    expect(sent).not.toMatch(/secret|bdsk-file|annote|jabref-meta/i);
    expect(sent).toHaveLength(LIBRARY.length);
    expect(sent).toContain("  Bdsk-Url-1 = {https://doi.org/10.1/x},");
    expect(sent).toContain("title = {U}");
    // A comment that is not JabRef's settings is the person's text, and stays.
    expect(sent).toContain("@comment{checked by hand}");
  });

  it("keeps back library settings that never close, and nothing after them", () => {
    const text = "@Comment{jabref-meta: fileDirectory:secret;\n\n@a{k, title = {T}}";
    const sent = withholdPrivateFields(text);
    expect(sent).not.toContain("secret");
    expect(sent).toContain("@a{k, title = {T}}");
  });

  it("is quick on a bibliography of thousands, damaged or not", () => {
    const entry = (index: number) =>
      `@article{k${index},\n title = {T${index}},\n abstract = {${"word ".repeat(300)}},\n`;
    const whole = Array.from({ length: 4000 }, (_, i) => `${entry(i)}}\n`).join("\n");
    const open = Array.from({ length: 4000 }, (_, i) => entry(i)).join("\n");
    const startedAt = performance.now();
    expect(withholdPrivateFields(whole)).not.toContain("word");
    expect(withholdPrivateFields(open)).not.toContain("word");
    expect(performance.now() - startedAt).toBeLessThan(5_000);
  });
});

function item(sha256: string): BufferItem {
  return {
    id: "refs",
    origin: "file",
    name: "refs.bib",
    rawName: "refs.bib",
    sourceSize: BIB.length,
    sourceFormat: "bib",
    detected: "bibtex",
    checks: ["bibcheck"],
    checksTouched: false,
    role: "bibliography",
    companions: {},
    options: defaultOptions,
    extract: { state: "ready", chars: BIB.length, words: 1, edited: false, sha256 },
    localFindings: [],
  };
}

describe("a submission and its answer", () => {
  beforeEach(() => docRegistry.clear());

  async function submit() {
    const sha256 = await sha256Hex(BIB);
    docRegistry.put("refs", {
      text: BIB,
      originalSha256: sha256,
      hadBom: false,
      eol: "\n",
    });
    const built = await buildSubmission([item(sha256)], "en");
    const document = built?.request.documents[0];
    if (document === undefined) throw new Error("nothing to submit");
    return { document, sha256 };
  }

  it("sends the blanked text with its own hash and length", async () => {
    const { document } = await submit();
    for (const secret of SECRETS) expect(JSON.stringify(document)).not.toContain(secret);
    expect(document.textSha256).toBe(await sha256Hex(document.text));
    expect(document.cpLength).toBe([...document.text].length);
    expect(docRegistry.get("refs")?.text).toBe(BIB);
  });

  it("does not take the kept-back fields for an edit, and does take an edit", async () => {
    const { document, sha256 } = await submit();
    expect(editedSinceSent("refs", document.textSha256, sha256)).toBe(false);
    expect(editedSinceSent("refs", document.textSha256, "0".repeat(64))).toBe(true);
  });

  it("puts a finding after an emoji in a kept-back field on its own words", async () => {
    const { document } = await submit();
    const whole = document.text.slice(
      document.text.indexOf("@article"),
      BIB.indexOf("@book"),
    );
    const title = "title = {The Art}";
    const cp = (text: string) => asCpOffset([...text].length);
    const at = document.text.indexOf(title);
    const anchors = [
      {
        kind: "range" as const,
        from: cp(document.text.slice(0, at)),
        to: cp(document.text.slice(0, at + title.length)),
        quote: title,
      },
      // An entry quoted whole carries the blanks in its quote.
      { kind: "range" as const, from: cp(""), to: cp(whole), quote: whole },
    ].map((anchor) => projectAnchor(anchor, "refs"));

    const { places } = resolveAnchors({
      texts: { refs: withholdPrivateFields(BIB) },
      bibEntries: {},
      issues: [{ issueId: "one", anchors }],
    });
    expect(places.one?.map((place) => place.status)).toEqual(["exact", "exact"]);
    const range = places.one?.[0]?.range;
    expect(BIB.slice(range?.from, range?.to)).toBe(title);
    expect(snapshotOf("refs")?.cpLength).toBe(document.cpLength);
  });
});

describe("what comes back", () => {
  it("has every private field again, under new keys and in a new order", () => {
    const corrected = `@book{knuth1968art,
  title = {The Art}
}

@article{he2016deep,
  title = {Deep Residual Learning},
  doi = {10.1109/CVPR.2016.90},
  year = {2016},
}
`;
    const file = returnPrivateFields(BIB, corrected);
    expect(file).toBe(`@book{knuth1968art,
  title = {The Art},
  groups = {Reading list},
  comment = {ask about this}
}

@article{he2016deep,
  title = {Deep Residual Learning},
  doi = {10.1109/CVPR.2016.90},
  year = {2016},
  file = {:C\\:\\\\Users\\\\someone\\\\he.pdf:PDF},
  Abstract = "A set \\{1, 2\\} of {"}layers{"} 😀,
    on two lines",
  owner = someone # {, too},
}
`);
  });

  it("has the library settings again at the end, once", () => {
    const corrected = "@book{y2, title = {U}}\n\n@article{x2,\n  title = {T}\n}\n";
    const file = returnPrivateFields(LIBRARY, corrected);
    const from = LIBRARY.indexOf("@Comment{jabref-meta: file");
    const settings = LIBRARY.slice(from, LIBRARY.indexOf("\n\n@book"));
    expect(file.endsWith(`}\n\n${settings}\n`)).toBe(true);
    expect(file).toContain("annote = {secret remark}");
    expect(file).toContain("Bdsk-File-12 = {secret two}");
    expect(returnPrivateFields(LIBRARY, file)).toBe(file);
    // A replacement for one entry does not bring the settings along.
    const range = { from: LIBRARY.indexOf("@book"), to: LIBRARY.length - 1 };
    expect(keepPrivateFields(LIBRARY, range, "@book{y, title = {V}}")).toBe(
      "@book{y, title = {V}}",
    );
  });

  it("never gives one work the fields of another that had its key", () => {
    const original =
      "@a{smith, title = {First paper}, abstract = {one}}\n@a{b, title = {Other work}, abstract = {two}}";
    const rewritten = "@a{b, title = {First paper}}\n@a{smith, title = {Other work}}";
    const file = returnPrivateFields(original, rewritten);
    expect(file.indexOf("{one}")).toBeLessThan(file.indexOf("@a{smith"));
    expect(file.indexOf("{two}")).toBeGreaterThan(file.indexOf("@a{smith"));
  });

  it("keeps the private fields of a stretch a replacement is put over", () => {
    const from = BIB.indexOf("@book");
    const range = { from, to: BIB.length - 1 };
    const kept = keepPrivateFields(
      BIB,
      range,
      "@book{knuth,\n  title = {The Art of It}\n}",
    );
    expect(kept).toContain("groups = {Reading list}");
    expect(kept).toContain("comment = {ask about this}");

    const fields = { from: BIB.indexOf("groups"), to: BIB.indexOf("  comment") };
    expect(keepPrivateFields(BIB, fields, "title = {Art},\n")).toBe(
      "title = {Art},\n  groups = {Reading list},\n",
    );
    expect(keepPrivateFields(BIB, range, "")).toBe("");
    const title = { from: BIB.indexOf("title"), to: BIB.indexOf("  file") };
    expect(keepPrivateFields(BIB, title, "title = {X},\n")).toBe("title = {X},\n");
  });

  it("names the fields the contract names", () => {
    expect([...privateFieldNames].sort()).toEqual([
      "abstract",
      "annote",
      "bdsk-file",
      "comment",
      "file",
      "groups",
      "owner",
    ]);
  });
});
