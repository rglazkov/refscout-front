import { getParser } from "@unified-latex/unified-latex-util-parse";

import { asDocOffset, type BibSpan } from "@/lib/domain";

import { duplicateFindings } from "./bib";
import { type Reading, emptyReading, unreadable } from "./reading";

/**
 * LaTeX, read by unified-latex. `.tex` and `.gls` are one format and one
 * reading: a glossary file is a LaTeX source that happens to be nothing but
 * definitions.
 *
 * The tree is not the document and never becomes it. What the person edits,
 * sends and downloads is the source exactly as they wrote it - commands,
 * comments, escaping and their own spacing included - and what the tree is for
 * is the question the source cannot answer by being looked at: where each entry
 * of a bibliography written inside the file sits, so that a finding naming an
 * entry key can be shown against the entry it names.
 *
 * A regular expression would find `\bibitem` too, and would also find it inside
 * a comment, inside a verbatim block and inside a macro that redefines it. The
 * tree knows the difference, which is the whole reason for reading one.
 */
type Node = {
  readonly type: string;
  readonly content?: string | readonly Node[];
  readonly args?: readonly Node[];
  readonly env?: string | readonly Node[];
  readonly openMark?: string;
  readonly position?: {
    readonly start: { offset: number };
    readonly end: { offset: number };
  };
};

export function readLatex(text: string): Reading {
  const from = whereToRead(text);
  if (from === null) return emptyReading();

  let root: Node;
  try {
    root = getParser().parse(from === 0 ? text : text.slice(from));
  } catch {
    return unreadable();
  }

  const bibEntries: BibSpan[] = [];
  for (const bibliography of environments(root, "thebibliography")) {
    bibEntries.push(...entriesOf(bibliography, from));
  }
  if (bibEntries.length === 0) return emptyReading();

  return {
    bibEntries,
    localFindings: duplicateFindings(bibEntries.map((entry) => entry.key)),
    complete: true,
  };
}

/**
 * Where in the source the tree has to start for it to find every bibliography
 * the whole tree would find, or null when there is nothing for it to find.
 *
 * The tree is the expensive part of reading a LaTeX file, and almost all of it
 * is spent on prose. unified-latex makes a node of every word and remembers
 * every attempt of its grammar at every position, so a dissertation of a
 * million characters takes tens of seconds and gigabytes of short-lived
 * objects to read in full - and this reading runs before the document's card
 * appears and again after every edit. What it is asked for lives in one place:
 * the `thebibliography` environment, which sits at the end of nearly every
 * source that has one.
 *
 * - A source with no `\bibitem` written in it has no entry to map, whatever the
 *   tree would say about it: a command is a node only where its name is
 *   written. Most dissertations are of this kind, because their bibliography
 *   is a `.bib` file of its own.
 * - Otherwise the tree starts at the line of the first `\begin` that could open
 *   a bibliography, and reads to the end. Starting at a line keeps a `%` written
 *   earlier on that line in front of the parser. Nothing written above that line
 *   changes which commands and environments the tree finds below it, with one
 *   kind of exception: a verbatim construct, inside which
 *   `\begin{thebibliography}` is only characters. unified-latex knows the ones
 *   in `VERBATIM_OPENERS`. Where any of them is written above that line, the
 *   whole source is read, as it always was.
 */
function whereToRead(text: string): number | null {
  if (!text.includes("\\bibitem")) return null;

  const name = text.indexOf("thebibliography");
  if (name === -1) return null;

  const begin = text.lastIndexOf("\\begin", name);
  const line = text.lastIndexOf("\n", begin === -1 ? name : begin) + 1;
  const above = text.slice(0, line);
  return VERBATIM_OPENERS.some((opener) => above.includes(opener)) ? 0 : line;
}

/**
 * How unified-latex's grammar opens a stretch it reads as characters rather
 * than as LaTeX: the inline commands, whose delimiters may be on a later line,
 * and the environments, whose name it reads straight after `\begin{`.
 * `\mint` covers `\mintinline` as well.
 */
const VERBATIM_OPENERS: readonly string[] = [
  "\\verb",
  "\\lstinline",
  "\\mint",
  "\\begin{verbatim",
  "\\begin{filecontents",
  "\\begin{comment",
  "\\begin{lstlisting",
  "\\begin{minted",
];

/**
 * Where each `\bibitem` of one bibliography sits. An entry runs from its own
 * command to the next one, and the last runs to the end of what the environment
 * holds - which is how the environment is laid out on the page and how a reader
 * of the file understands it.
 *
 * `shift` is where in the source the tree began: its positions count from
 * there, and the map counts from the start of the document.
 */
function entriesOf(bibliography: Node, shift: number): readonly BibSpan[] {
  const items: { key: string; from: number }[] = [];
  for (const macro of macros(bibliography)) {
    if (macro.content !== "bibitem") continue;
    const key = firstMandatory(macro);
    const start = macro.position?.start.offset;
    if (key === undefined || start === undefined) continue;
    items.push({ key, from: start + shift });
  }

  const end = lastOffset(bibliography) + shift;
  return items.map((item, index) => ({
    key: item.key,
    from: asDocOffset(item.from),
    to: asDocOffset(items[index + 1]?.from ?? end),
  }));
}

/**
 * The text of a macro's first argument written in braces. The optional argument
 * of `\bibitem[Jo20]{jones2020}` is the label a reader sees and is not the key,
 * so the marks are what decides rather than the position in the list.
 */
function firstMandatory(macro: Node): string | undefined {
  for (const argument of macro.args ?? []) {
    if (argument.openMark !== "{") continue;
    return flatten(argument).trim();
  }
  return undefined;
}

/** Every string a node holds, in order and without the commands between them. */
function flatten(node: Node): string {
  if (typeof node.content === "string") return node.type === "string" ? node.content : "";
  let text = "";
  for (const child of node.content ?? []) text += flatten(child);
  return text;
}

/**
 * The tree is walked here rather than with the visitor package beside it. What
 * is asked of it is "every node under this one", the answer is six lines, and
 * the alternative is a second dependency for a depth-first walk.
 */
function* nodes(node: Node): Generator<Node> {
  yield node;
  if (typeof node.content !== "string") {
    for (const child of node.content ?? []) yield* nodes(child);
  }
  for (const argument of node.args ?? []) yield* nodes(argument);
}

function* macros(node: Node): Generator<Node> {
  for (const candidate of nodes(node)) {
    if (candidate.type === "macro") yield candidate;
  }
}

function environments(root: Node, name: string): readonly Node[] {
  const found: Node[] = [];
  for (const node of nodes(root)) {
    if (node.type !== "environment") continue;
    const env = typeof node.env === "string" ? node.env : flattenAll(node.env ?? []);
    if (env === name) found.push(node);
  }
  return found;
}

function flattenAll(list: readonly Node[]): string {
  return list.map((node) => flatten(node)).join("");
}

/**
 * The end of the last thing the environment holds. The environment's own
 * position runs past it to the closing command, and an entry that reached that
 * far would swallow `\end{thebibliography}` into the last reference.
 */
function lastOffset(node: Node): number {
  let end = node.position?.start.offset ?? 0;
  if (typeof node.content === "string") return end;
  for (const child of node.content ?? []) {
    for (const descendant of nodes(child)) {
      const offset = descendant.position?.end.offset;
      if (offset !== undefined && offset > end) end = offset;
    }
  }
  return end;
}
