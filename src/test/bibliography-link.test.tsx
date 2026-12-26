// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { bibliographyFor } from "@/features/intake/pair";
import { useIntake } from "@/features/intake/use-intake";
import { incompleteOf, readWith, sendingItems } from "@/features/plan/compute";
import { DocumentPlan } from "@/features/plan/document-plan";
import {
  docRegistry,
  namedBibliographies,
  needsBibliographyFile,
  releaseAllSourceFiles,
} from "@/lib/docs";
import { type BufferItem } from "@/lib/domain";
import { useBufferStore } from "@/stores";

import messages from "../messages/en.json";

const extract = vi.hoisted(() => vi.fn());
const readProjectOf = vi.hoisted(() => vi.fn());
vi.mock("@/workers", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  extract,
  readProjectOf,
}));

const MAIN = [
  "\\documentclass{article}",
  "\\begin{document}",
  "Attention \\cite{vaswani2017} and a missing key \\cite{nokey2020}.",
  "\\bibliography{refs}",
  "\\end{document}",
].join("\n");
const REFS =
  "@article{vaswani2017,\n  title = {Attention is all you need},\n  year = {2017}\n}\n";
const OWN_LIST = [
  "\\documentclass{article}",
  "\\begin{document}",
  "Attention \\cite{vaswani}.",
  "\\begin{thebibliography}{9}",
  "\\bibitem{vaswani} A. Vaswani et al. Attention is all you need. NeurIPS, 2017.",
  "\\end{thebibliography}",
  "\\end{document}",
].join("\n");

beforeEach(() => {
  useBufferStore.setState({ items: [] });
  docRegistry.clear();
  releaseAllSourceFiles();
  extract.mockReset();
  readProjectOf.mockReset();
  // The parsers' worker is not here: a text file is read as what it holds.
  extract.mockImplementation((input: { bytes: Uint8Array }) =>
    Promise.resolve({
      extracted: {
        text: new TextDecoder().decode(input.bytes),
        hadBom: false,
        eol: "\n",
      },
    }),
  );
});

afterEach(() => {
  cleanup();
});

function bring(name: string, body: string): File {
  return new File([body], name, { type: "text/plain" });
}

async function drop(files: readonly File[]): Promise<readonly BufferItem[]> {
  const { result } = renderHook(() => useIntake());
  await act(async () => {
    await result.current.addFiles(files);
  });
  return useBufferStore.getState().items;
}

function named(items: readonly BufferItem[], name: string): BufferItem {
  const item = items.find((candidate) => candidate.name === name);
  if (item === undefined) throw new Error(`no ${name} in the list`);
  return item;
}

/** How many times BibCheck is asked for in what would be sent. */
function bibcheckRuns(items: readonly BufferItem[]): number {
  return sendingItems(items, null).filter((item) => item.checks.includes("bibcheck"))
    .length;
}

describe("the bibliography a LaTeX source names", () => {
  it("is read from \\bibliography and \\addbibresource, not from a comment", () => {
    expect(namedBibliographies("\\bibliography{refs, extra}")).toEqual(["refs", "extra"]);
    expect(namedBibliographies("\\addbibresource{bib/My Refs.bib}")).toEqual(["my refs"]);
    expect(namedBibliographies("% \\bibliography{old}\n\\bibliography{refs}")).toEqual([
      "refs",
    ]);
    expect(namedBibliographies("\\bibliographystyle{plain}")).toEqual([]);
  });

  it("is missing only where the references live in a file of their own", () => {
    expect(needsBibliographyFile(MAIN)).toBe(true);
    // Its own \bibitem list is its bibliography.
    expect(needsBibliographyFile(OWN_LIST)).toBe(false);
    // A PDF, a Word file and a pasted list name no file at all.
    expect(needsBibliographyFile("Text. References [1] A. Author. A title. 2020.")).toBe(
      false,
    );
  });

  it("is chosen by name, or because it is the only one, and never by a guess", () => {
    const refs = { name: "refs.bib" };
    const extra = { name: "extra.bib" };
    expect(bibliographyFor(MAIN, [refs, extra])).toBe(refs);
    expect(bibliographyFor(MAIN, [{ name: "references.bib" }])).toEqual({
      name: "references.bib",
    });
    // Two files and neither is named: left for the person to choose.
    expect(bibliographyFor(MAIN, [{ name: "a.bib" }, extra])).toBeUndefined();
    // Both named: two bibliographies and one slot.
    expect(bibliographyFor("\\bibliography{refs,extra}", [refs, extra])).toBeUndefined();
    // A source that asks for no file is given none.
    expect(bibliographyFor(OWN_LIST, [refs])).toBeUndefined();
  });
});

describe("main.tex and the .bib that arrived with it", () => {
  it("are still checked when each of them names the other", async () => {
    const items = await drop([bring("main.tex", MAIN), bring("refs.bib", REFS)]);
    const main = named(items, "main.tex");
    // The person also points the .bib at its manuscript, on the .bib's card.
    const both = items.map((item) =>
      item.name === "refs.bib"
        ? { ...item, companions: { ...item.companions, bibcheck: main.id } }
        : item,
    );
    // Only the bibliography stands aside; the manuscript's check runs.
    expect(readWith(named(both, "main.tex"), both, null)).toBeUndefined();
    expect(bibcheckRuns(both)).toBe(1);
    expect(sendingItems(both, null).map((item) => item.name)).toEqual([
      "main.tex",
      "refs.bib",
    ]);
  });

  it("are linked when they are dropped side by side, and the .bib is checked once", async () => {
    const items = await drop([bring("main.tex", MAIN), bring("refs.bib", REFS)]);
    const main = named(items, "main.tex");
    const refs = named(items, "refs.bib");

    expect(main.companions.bibcheck).toBe(refs.id);
    expect(readWith(refs, items, null)?.id).toBe(main.id);

    // One BibCheck, on the manuscript; the bibliography travels with it.
    const sending = sendingItems(items, null);
    expect(bibcheckRuns(items)).toBe(1);
    expect(sending.map((item) => [item.name, item.checks.includes("bibcheck")])).toEqual([
      ["main.tex", true],
      ["refs.bib", false],
    ]);
    // And the plan no longer says the manuscript has no bibliography.
    expect(incompleteOf(main, items)).toEqual([]);
  });

  it("and the plan of the .bib says where it is checked, not that it will run", async () => {
    const items = await drop([bring("main.tex", MAIN), bring("refs.bib", REFS)]);
    render(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
        <DocumentPlan item={named(items, "refs.bib")} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByTestId("plan-running").textContent).toBe(
      "BibCheck reads this file together with main.tex, so its references are checked once, there.",
    );
  });

  it("are linked when they come out of one .zip", async () => {
    readProjectOf.mockResolvedValue({
      ok: true,
      project: {
        main: "paper/main.tex",
        text: MAIN,
        joined: 1,
        bibliographies: [{ path: "paper/refs.bib", text: REFS }],
        missing: [],
      },
    });
    const items = await drop([bring("paper.zip", "PK")]);
    const main = named(items, "main.tex");
    const refs = named(items, "refs.bib");

    expect(main.companions.bibcheck).toBe(refs.id);
    expect(bibcheckRuns(items)).toBe(1);
    expect(main.project?.archive).toBe("paper.zip");
  });

  it("are linked when the .bib is brought in after the manuscript", async () => {
    await drop([bring("main.tex", MAIN)]);
    const items = await drop([bring("refs.bib", REFS)]);

    expect(named(items, "main.tex").companions.bibcheck).toBe(
      named(items, "refs.bib").id,
    );
    expect(bibcheckRuns(items)).toBe(1);
  });

  it("the .bib is checked on its own again once the manuscript is gone", async () => {
    const items = await drop([bring("main.tex", MAIN), bring("refs.bib", REFS)]);
    act(() => useBufferStore.getState().remove(named(items, "main.tex").id));

    const left = useBufferStore.getState().items;
    expect(left.map((item) => item.name)).toEqual(["refs.bib"]);
    expect(readWith(named(left, "refs.bib"), left, null)).toBeUndefined();
    expect(bibcheckRuns(left)).toBe(1);
  });

  it("two bibliographies and one manuscript are left as they were", async () => {
    const items = await drop([
      bring("main.tex", MAIN.replace("{refs}", "{refs,extra}")),
      bring("refs.bib", REFS),
      bring("extra.bib", REFS.replace("vaswani2017", "other2018")),
    ]);
    expect(named(items, "main.tex").companions.bibcheck).toBeUndefined();
    expect(bibcheckRuns(items)).toBe(3);
  });
});

describe("what the plan says is missing", () => {
  it("names the .bib file for a source that cites one, and for nothing else", async () => {
    const items = await drop([
      bring("main.tex", MAIN),
      bring("own-list.tex", OWN_LIST),
      bring("list.txt", "[1] A. Vaswani et al. Attention is all you need. 2017."),
    ]);
    expect(incompleteOf(named(items, "main.tex"), items)).toEqual(["bibcheck"]);
    expect(incompleteOf(named(items, "own-list.tex"), items)).toEqual([]);
    expect(incompleteOf(named(items, "list.txt"), items)).toEqual([]);

    const alone = await drop([bring("refs.bib", REFS)]);
    expect(incompleteOf(named(alone, "refs.bib"), alone)).toEqual([]);
  });
});
