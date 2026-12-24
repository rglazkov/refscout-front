import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { type LatexProject, readLatexProject } from "@/lib/parse";

function archive(files: Record<string, string | Uint8Array>): Uint8Array {
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, data]) => [
        name,
        typeof data === "string" ? strToU8(data) : data,
      ]),
    ),
  );
}

/** The project of an archive that is expected to open. */
function projectOf(files: Record<string, string | Uint8Array>): LatexProject {
  const answer = readLatexProject(archive(files));
  if (!answer.ok) throw new Error(answer.refusal.code);
  return answer.project;
}

const START = "\\documentclass{article}\n\\begin{document}\n";
const END = "\\end{document}\n";

describe("a LaTeX project brought as a .zip", () => {
  it("writes every included file in where it is included and takes the named bibliography", () => {
    const answer = readLatexProject(
      archive({
        "main.tex":
          "\\documentclass{article}\n\\begin{document}\n\\input{sections/intro}\n\\include{sections/method.tex}\n% \\input{sections/old}\n\\bibliography{refs}\n\\end{document}\n",
        "sections/intro.tex": "Intro text \\cite{a}.\n\\input{sections/detail}\n",
        "sections/detail.tex": "Detail.\n",
        "sections/method.tex": "Method.\n",
        "sections/old.tex": "Old.\n",
        "refs.bib": "@article{a, title={A}}\n",
        "unused.bib": "@article{b, title={B}}\n",
        "__MACOSX/main.tex": "\\documentclass{junk}",
      }),
    );
    expect(answer.ok).toBe(true);
    if (!answer.ok) return;
    const { project } = answer;
    expect(project.main).toBe("main.tex");
    expect(project.text).toContain("Intro text \\cite{a}.");
    expect(project.text).toContain("Detail.");
    expect(project.text).toContain("Method.");
    // A commented-out inclusion is left as the author left it.
    expect(project.text).toContain("% \\input{sections/old}");
    expect(project.text).not.toContain("Old.");
    expect(project.joined).toBe(4);
    expect(project.bibliographies.map((bib) => bib.path)).toEqual(["refs.bib"]);
    expect(project.missing).toEqual([]);
  });

  it("names the files the main file includes that the archive does not hold", () => {
    const answer = readLatexProject(
      archive({
        "paper/main.tex": "\\documentclass{article}\n\\input{intro}\n\\input{appendix}\n",
        "paper/intro.tex": "Intro.\n",
        "paper/refs.bib": "@misc{x}\n",
      }),
    );
    expect(answer.ok && answer.project.missing).toEqual(["appendix"]);
    // No bibliography is named, so every .bib in the archive is taken.
    expect(answer.ok && answer.project.bibliographies.map((bib) => bib.path)).toEqual([
      "paper/refs.bib",
    ]);
  });

  it("prefers main.tex among several files that start a document, and survives a loop", () => {
    const answer = readLatexProject(
      archive({
        "a/other.tex": "\\documentclass{article}\nOther.\n",
        "main.tex": "\\documentclass{article}\n\\input{loop}\n",
        "loop.tex": "Loop \\input{loop}\n",
      }),
    );
    expect(answer.ok && answer.project.main).toBe("main.tex");
    expect(answer.ok && answer.project.text).toContain("Loop \\input{loop}");
  });

  it("refuses an archive with no file that starts a document, and one that is not a zip", () => {
    expect(readLatexProject(archive({ "notes.tex": "Just notes.\n" }))).toEqual({
      ok: false,
      refusal: { code: "PROJECT_NO_MAIN" },
    });
    expect(readLatexProject(strToU8("not a zip at all"))).toEqual({
      ok: false,
      refusal: { code: "PROJECT_UNREADABLE" },
    });
  });

  it("finds every inclusion of a line, and the one after an escaped percent", () => {
    const project = projectOf({
      "main.tex": `${START}\\input{a}\\input{b} and 50\\% \\input{c}\n% \\input{d}\n\\include{gone}\\include{lost}\n${END}`,
      "a.tex": "Alpha.\n",
      "b.tex": "Beta.",
      "c.tex": "Gamma.\n",
      "d.tex": "Delta.\n",
    });
    expect(project.text).toContain("Alpha.\nBeta.\n and 50\\% Gamma.");
    expect(project.text).not.toContain("Delta.");
    expect(project.joined).toBe(4);
    expect(project.missing).toEqual(["gone", "lost"]);
  });

  it("reads a name without braces, and leaves look-alike commands alone", () => {
    const project = projectOf({
      "main.tex": `\\documentclass{article}\n\\usepackage[utf8]{inputenc}\n\\inputencoding{utf8}\n\\newcommand{\\fig}[1]{\\input{fig/#1}}\n\\begin{document}\n\\input chapter\n\\includegraphics{plot}\n${END}`,
      "chapter.tex": "Chapter.\n",
    });
    expect(project.text).toContain("Chapter.");
    expect(project.text).toContain("\\inputencoding{utf8}");
    expect(project.text).toContain("\\includegraphics{plot}");
    expect(project.missing).toEqual([]);
  });

  it("follows an import into its folder and reads its own inclusions from there", () => {
    const project = projectOf({
      "main.tex": `${START}\\import{parts/}{one}\n\\subimport{parts/}{two}\n\\import{parts}{absent}\n${END}`,
      "parts/one.tex": "One. \\input{deep}\n",
      "parts/two.tex": "Two. \\subimport{more/}{three}\n",
      "parts/more/three.tex": "Three.\n",
      "parts/deep.tex": "Deep.\n",
    });
    for (const part of ["One.", "Deep.", "Two.", "Three."]) {
      expect(project.text).toContain(part);
    }
    expect(project.joined).toBe(5);
    expect(project.missing).toEqual(["parts/absent"]);
  });

  it("takes only the body of a chapter that also builds alone, and never as the main file", () => {
    const project = projectOf({
      "chapter.tex": `\\documentclass[thesis]{subfiles}\n${START.split("\n")[1]}\nChapter.\n${END}`,
      "thesis.tex": `${START}\\subfile{chapter}\nAfter the chapter.\n${END}`,
    });
    expect(project.main).toBe("thesis.tex");
    expect(project.text.match(/\\documentclass/g)).toHaveLength(1);
    expect(project.text.match(/\\end\{document\}/g)).toHaveLength(1);
    expect(project.text.indexOf("Chapter.")).toBeLessThan(
      project.text.indexOf("After the chapter."),
    );
  });

  it("keeps a comment at the end of a file from swallowing the line that included it", () => {
    const project = projectOf({
      "main.tex": `${START}\\input{a} and the rest\n${END}`,
      "a.tex": "Alpha. % a note to self",
    });
    expect(project.text).toContain("Alpha. % a note to self\n and the rest");
  });

  it("reads files that are not in UTF-8 the way it reads them outside an archive", () => {
    const project = projectOf({
      "main.tex": `${START}\\input{a}\n\\bibliography{refs}\n${END}`,
      "a.tex": Uint8Array.from([0x63, 0x61, 0x66, 0xe9]),
      "refs.bib": Uint8Array.from([0x47, 0xf6, 0x64, 0x65, 0x6c]),
    });
    expect(project.text).toContain("café");
    expect(project.bibliographies[0]?.text).toBe("Gödel");
  });

  it("takes every bibliography named on one line", () => {
    const project = projectOf({
      "main.tex": `\\documentclass{article}\n\\addbibresource{a.bib}\\addbibresource{b.bib} % \\addbibresource{c.bib}\n${END}`,
      "a.bib": "@misc{a}",
      "b.bib": "@misc{b}",
      "c.bib": "@misc{c}",
    });
    expect(project.bibliographies.map((bib) => bib.path)).toEqual(["a.bib", "b.bib"]);
  });

  it("puts a thesis together whole, in a time nobody waits for", () => {
    const chapters = Array.from({ length: 40 }, (_, chapter) =>
      Array.from(
        { length: 900 },
        (_, line) =>
          `Sentence ${chapter * 900 + line} holds 50\\% of ${(line * 7919) % 104729} cases \\cite{k${line}}. % note ${line}`,
      ).join("\n"),
    );
    const files: Record<string, string> = {
      "main.tex": `${START}${chapters.map((_, index) => `\\include{ch/c${index}}`).join(" ")}\n${END}`,
    };
    chapters.forEach((text, index) => {
      files[`ch/c${index}.tex`] = text;
    });
    const bytes = archive(files);
    const started = performance.now();
    const answer = readLatexProject(bytes);
    const took = performance.now() - started;
    expect(answer.ok && answer.project.joined).toBe(41);
    expect(answer.ok && answer.project.missing).toEqual([]);
    for (const text of chapters) {
      expect(answer.ok && answer.project.text.includes(text)).toBe(true);
    }
    expect(took).toBeLessThan(5_000);
  });

  it("refuses small files that multiply into a text without end", () => {
    const files: Record<string, string> = { "main.tex": `${START}\\input{f0}\n${END}` };
    for (let index = 0; index < 12; index += 1) {
      files[`f${index}.tex`] = `\\input{f${index + 1}}\n`.repeat(20);
    }
    files["f12.tex"] = "x";
    expect(readLatexProject(archive(files))).toMatchObject({
      ok: false,
      refusal: { code: "PROJECT_TOO_LARGE" },
    });
  });
});
