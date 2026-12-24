/**
 * An author's statement about the tools used on a manuscript, put together
 * from the sentences in the page's text file.
 *
 * Two texts come out of it, because authors are asked for two: a paragraph for
 * the manuscript that says what each tool did, and a short one for the cover
 * letter. Both name every chosen tool as working with a language model or
 * without one, since that is the question a disclosure answers.
 */
export type DisclosureTool = {
  readonly name: string;
  /** What the tool did, as a sentence of the statement. */
  readonly sentence: string;
  /** Whether a language model works in it. */
  readonly model?: boolean;
};

/**
 * The sentences around the tools. `{tools}` and `{other}` stand where the
 * chosen names and the author's own words go.
 */
export type DisclosurePhrases = {
  readonly opening: string;
  readonly coverOpening: string;
  /** Said of the chosen tools a language model works in. */
  readonly model: string;
  /** Said of the chosen tools without one. */
  readonly noModel: string;
  readonly other: string;
  readonly closing: string;
  readonly coverClosing: string;
};

export type Disclosure = {
  readonly statement: string;
  readonly coverLetter: string;
};

/**
 * The value goes in through a function: a replacement given as a string would
 * read `$&` in the author's own words as an instruction.
 */
const fill = (phrase: string, name: string, value: string) =>
  phrase.replace(`{${name}}`, () => value);

/** Both texts, or nothing while no tool is chosen. */
export function composeDisclosure({
  tools,
  other,
  phrases,
  locale,
}: {
  /** The chosen tools, in the order the page lists them. */
  readonly tools: readonly DisclosureTool[];
  /** Other tools, in the author's own words. */
  readonly other: string;
  readonly phrases: DisclosurePhrases;
  readonly locale: string;
}): Disclosure | null {
  if (tools.length === 0) return null;

  const names = (list: readonly DisclosureTool[], type: Intl.ListFormatType) =>
    new Intl.ListFormat(locale, { type }).format(list.map((tool) => tool.name));

  const withModel = tools.filter((tool) => tool.model === true);
  const withoutModel = tools.filter((tool) => tool.model !== true);
  const noModel =
    withoutModel.length === 0
      ? []
      : [fill(phrases.noModel, "tools", names(withoutModel, "disjunction"))];

  // The phrase brings its own full stop.
  const own = other.trim().replace(/\.+$/, "");
  const others = own === "" ? [] : [fill(phrases.other, "other", own)];

  return {
    // The sentence of a tool with a model already says what the model did.
    statement: [
      phrases.opening,
      ...tools.map((tool) => tool.sentence),
      ...noModel,
      ...others,
      phrases.closing,
    ].join(" "),
    coverLetter: [
      fill(phrases.coverOpening, "tools", names(tools, "conjunction")),
      ...(withModel.length === 0
        ? []
        : [fill(phrases.model, "tools", names(withModel, "conjunction"))]),
      ...noModel,
      ...others,
      phrases.coverClosing,
    ].join(" "),
  };
}
