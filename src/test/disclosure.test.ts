import { describe, expect, it } from "vitest";

import { composeDisclosure } from "@/lib/disclosure";

/**
 * The statement an author copies into a manuscript. What matters is that it
 * says neither more nor less than what was ticked, and that every tool is named
 * as working with a language model or without one.
 */
const phrases = {
  opening: "Opening.",
  coverOpening: "Used: {tools}.",
  model: "Model: {tools}.",
  noModel: "No model: {tools}.",
  other: "Others: {other}.",
  closing: "Closing.",
  coverClosing: "Cover closing.",
};
const scout = { name: "Scout", sentence: "Scout searched." };
const bibcheck = { name: "BibCheck", sentence: "BibCheck checked." };
const cite = { name: "Cite", sentence: "Cite asked a model.", model: true };

const compose = (tools: Parameters<typeof composeDisclosure>[0]["tools"], other = "") =>
  composeDisclosure({ tools, other, phrases, locale: "en" });

describe("the disclosure statement", () => {
  it("is not written while no tool is chosen", () => {
    expect(compose([])).toBeNull();
    expect(compose([], "Grammarly")).toBeNull();
  });

  it("names tools with a model and tools without one apart", () => {
    expect(compose([scout, bibcheck, cite])).toEqual({
      statement:
        "Opening. Scout searched. BibCheck checked. Cite asked a model. No model: Scout or BibCheck. Closing.",
      coverLetter:
        "Used: Scout, BibCheck, and Cite. Model: Cite. No model: Scout or BibCheck. Cover closing.",
    });
  });

  it("leaves out the sentence about a kind of tool nobody ticked", () => {
    expect(compose([scout])?.coverLetter).toBe(
      "Used: Scout. No model: Scout. Cover closing.",
    );
    expect(compose([cite])?.coverLetter).toBe("Used: Cite. Model: Cite. Cover closing.");
  });

  it("carries the author's own words as they were typed, with one full stop", () => {
    const written = compose([cite], "  Tool $& for {tools}. ");
    expect(written?.statement).toBe(
      "Opening. Cite asked a model. Others: Tool $& for {tools}. Closing.",
    );
    expect(written?.coverLetter).toContain("Others: Tool $& for {tools}. Cover");
    expect(compose([cite], "   ")?.statement).not.toContain("Others");
  });
});
