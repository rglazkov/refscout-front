/**
 * What a bibliography holds that is the person's own and not the work's.
 *
 * A reference manager keeps its housekeeping in the same file as the
 * references: where the PDF sits on this computer, whose library it is, which
 * folders the entry was sorted into, what was jotted down about it, and the
 * whole abstract. No check reads any of it, and some of it names a person or a
 * disk, so none of it leaves the browser. The document itself is untouched -
 * the fields are on screen, in the editor and in every file that is downloaded.
 *
 * JabRef also keeps settings of the whole library in comment blocks that begin
 * with `jabref-meta`, the folder of the files and the tree of groups among
 * them. Such a block is kept back whole.
 *
 * In the copy that is sent each of these is overwritten with spaces, one for
 * every unit of the string, and its line breaks stay. That is what keeps an
 * answer readable: every offset counted over the sent copy is the same offset
 * in the document, with nothing to convert, and space between two fields means
 * nothing in BibTeX.
 */
export const privateFieldNames = [
  "file",
  "owner",
  "groups",
  "comment",
  "abstract",
  "annote",
  // BibDesk numbers them, one for each file: `bdsk-file-1`, `bdsk-file-2`.
  "bdsk-file",
] as const;

const PRIVATE: ReadonlySet<string> = new Set(privateFieldNames);

/** Whether there is anything to look for, before anything is walked. */
const MENTIONED = new RegExp(
  `(?:${privateFieldNames.join("|")})(?:-\\d+)?\\s*=|jabref-meta`,
  "i",
);

type Field = {
  readonly name: string;
  readonly from: number;
  /** Where the value ends. */
  readonly to: number;
  /** Where the comma after the value ends, or the value when there is none. */
  readonly end: number;
};

type Entry = {
  readonly from: number;
  readonly key: string;
  /** The first position after the key and its comma. */
  readonly body: number;
  readonly fields: readonly Field[];
};

/** The text as it may be sent: the same length, with the private fields blank. */
export function withholdPrivateFields(text: string): string {
  const kept = [...privateFieldsOf(text), ...libraryBlocksOf(text)].sort(
    (left, right) => left.from - right.from,
  );
  if (kept.length === 0) return text;
  let sent = "";
  let at = 0;
  for (const { from, end } of kept) {
    if (end <= at) continue;
    const start = Math.max(at, from);
    sent += text.slice(at, start);
    sent += text.slice(start, end).replace(/[^\n]+/g, (line) => " ".repeat(line.length));
    at = end;
  }
  return sent + text.slice(at);
}

/**
 * Puts the private fields of `original` back into a bibliography that was
 * written from the sent copy, and therefore without them.
 *
 * The entries are matched by what they are about before what they are called: a
 * check may have rewritten the citation keys and the order, and the key of one
 * entry may now belong to another. An entry with no counterpart is one the
 * check left out, and its fields stay with the original. The blocks about the
 * whole library go to the end of the file, which is where JabRef writes them.
 */
export function returnPrivateFields(original: string, rewritten: string): string {
  if (!MENTIONED.test(original)) return rewritten;
  const blocks = libraryBlocksOf(original).map(({ from, end }) =>
    original.slice(from, end),
  );
  return withBlocks(returnFields(original, rewritten), blocks);
}

function withBlocks(text: string, blocks: readonly string[]): string {
  const missing = blocks.filter((block) => !text.includes(block));
  if (missing.length === 0) return text;
  const gap = text === "" ? "" : text.endsWith("\n") ? "\n" : "\n\n";
  return `${text}${gap}${missing.join("\n\n")}\n`;
}

function returnFields(original: string, rewritten: string): string {
  const sources = readEntries(original).map((entry) => describe(original, entry));
  const targets = readEntries(rewritten).map((entry) => describe(rewritten, entry));
  if (!sources.some((source) => source.entry.fields.some(isPrivate))) return rewritten;

  const pairs = pair(sources, targets);
  let out = "";
  let at = 0;
  for (const target of targets) {
    const source = pairs.get(target);
    if (source === undefined) continue;
    const written = new Set(target.entry.fields.map((field) => field.name));
    const missing = source.entry.fields.filter(
      (field) => isPrivate(field) && !written.has(field.name),
    );
    if (missing.length === 0) continue;

    const last = target.entry.fields.at(-1);
    const place = last?.to ?? target.entry.body;
    const indent = last === undefined ? "  " : indentAt(rewritten, last.from);
    const raw = missing.map((field) => original.slice(field.from, field.to));
    out += rewritten.slice(at, place);
    out += last === undefined ? "" : ",";
    out += raw.map((field) => `\n${indent}${field}`).join(",");
    at = place;
  }
  return out + rewritten.slice(at);
}

/**
 * A replacement a check proposed for one stretch of the document, with the
 * private fields that stand in that stretch carried over into it. The check
 * never saw them, so putting its text in as it came would delete them.
 *
 * A replacement by nothing removes the stretch, and what is in it goes too.
 */
export function keepPrivateFields(
  text: string,
  range: { readonly from: number; readonly to: number },
  replacement: string,
): string {
  if (replacement.trim() === "") return replacement;
  const blocks = libraryBlocksOf(text)
    .filter(({ from, end }) => from >= range.from && end <= range.to)
    .map(({ from, end }) => text.slice(from, end));
  return withBlocks(keepFields(text, range, replacement), blocks);
}

function keepFields(
  text: string,
  range: { readonly from: number; readonly to: number },
  replacement: string,
): string {
  const inside = privateFieldsOf(text).filter(
    (field) => field.from >= range.from && field.to <= range.to,
  );
  if (inside.length === 0) return replacement;

  const replaced = text.slice(range.from, range.to);
  if (readEntries(replaced).length > 0 && readEntries(replacement).length > 0) {
    return returnFields(replaced, replacement);
  }
  // Fields of one entry replaced by fields: the private ones follow the new.
  const head = replacement.trimEnd();
  const raw = inside.map((field) => text.slice(field.from, field.to)).join(",\n  ");
  const comma = replaced.trimEnd().endsWith(",") ? "," : "";
  return `${head}${head.endsWith(",") ? "" : ","}\n  ${raw}${comma}${replacement.slice(head.length)}`;
}

function isPrivate(field: Field): boolean {
  return PRIVATE.has(field.name.replace(/^(bdsk-file)-\d+$/, "$1"));
}

type Stretch = { readonly from: number; readonly end: number };

/**
 * The comment blocks JabRef keeps the settings of the library in, whole. One
 * that never closes runs up to the next line that begins with `@`.
 */
function libraryBlocksOf(text: string): readonly Stretch[] {
  const blocks: Stretch[] = [];
  const opening = /@[ \t]*comment\s*\{\s*jabref-meta\b/gi;
  for (let match = opening.exec(text); match !== null; match = opening.exec(text)) {
    const next = /\n[ \t]*@/g;
    next.lastIndex = opening.lastIndex;
    const bound = next.exec(text)?.index ?? text.length;
    const brace = text.indexOf("{", match.index);
    const end =
      bracedEnd(text, brace, bound, false) ??
      bracedEnd(text, brace, bound, true) ??
      bound;
    blocks.push({ from: match.index, end });
    opening.lastIndex = end;
  }
  return blocks;
}

function privateFieldsOf(text: string): readonly Field[] {
  if (!MENTIONED.test(text)) return [];
  return readEntries(text).flatMap((entry) => entry.fields.filter(isPrivate));
}

/** The whitespace a line begins with, when a field is the first thing on it. */
function indentAt(text: string, from: number): string {
  const line = text.slice(text.lastIndexOf("\n", from - 1) + 1, from);
  return line.trim() === "" ? line : "  ";
}

/* ---- which entry is which ------------------------------------------------ */

type Described = {
  readonly entry: Entry;
  readonly doi: string;
  readonly title: string;
  readonly words: ReadonlySet<string>;
};

function describe(text: string, entry: Entry): Described {
  const value = (name: string): string => {
    const field = entry.fields.find((candidate) => candidate.name === name);
    if (field === undefined) return "";
    const whole = text.slice(field.from, field.to);
    return whole.slice(whole.indexOf("=") + 1);
  };
  const words = value("title")
    .replace(/\\[A-Za-z]+/g, " ")
    .replace(/[{}\\"'`^~]/g, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== "");
  return {
    entry,
    doi: value("doi")
      .replace(/[{}"\s\\]/g, "")
      .toLowerCase()
      .replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:)/, ""),
    title: words.join(" "),
    words: new Set(words),
  };
}

function pair(
  sources: readonly Described[],
  targets: readonly Described[],
): ReadonlyMap<Described, Described> {
  const pairs = new Map<Described, Described>();
  const [onlySource, onlyTarget] = [sources[0], targets[0]];
  if (
    sources.length === 1 &&
    targets.length === 1 &&
    onlySource !== undefined &&
    onlyTarget !== undefined
  ) {
    return pairs.set(onlyTarget, onlySource);
  }

  const sameKey = (a: Described, b: Described) => a.entry.key === b.entry.key;
  const sameDoi = (a: Described, b: Described) => a.doi !== "" && a.doi === b.doi;
  const sameTitle = (a: Described, b: Described) => a.title !== "" && a.title === b.title;
  // From the surest evidence to the least: a pair made by one rule is out of
  // reach of the next.
  const rules = [
    (a: Described, b: Described) => sameKey(a, b) && (sameDoi(a, b) || sameTitle(a, b)),
    sameDoi,
    sameTitle,
    (a: Described, b: Described) => sameKey(a, b) && titlesAgree(a, b),
  ];
  const free = new Set(sources);
  for (const rule of rules) {
    for (const target of targets) {
      if (pairs.has(target)) continue;
      for (const source of free) {
        if (!rule(source, target)) continue;
        pairs.set(target, source);
        free.delete(source);
        break;
      }
    }
  }
  return pairs;
}

/** A corrected title keeps most of its words; another work's title does not. */
function titlesAgree(a: Described, b: Described): boolean {
  if (a.words.size === 0 || b.words.size === 0) return true;
  const shared = [...a.words].filter((word) => b.words.has(word)).length;
  return shared * 2 >= Math.min(a.words.size, b.words.size);
}

/* ---- where the fields are ------------------------------------------------ */

/**
 * The boundaries of every field of every entry.
 *
 * The library that reads bibliographies here gives back values and not places,
 * and blanking a field needs its place. So this finds boundaries and nothing
 * else: no value is interpreted, and no conclusion about the file is drawn from
 * it. It has to hold up on a file that is damaged, because a field it loses
 * sight of is a field that is sent - so where a value does not close, the field
 * is taken to run up to the next line that begins one.
 *
 * Entries are found in any text, a manuscript with a bibliography written into
 * it included, and nothing outside an entry is ever a field.
 */
function readEntries(text: string): readonly Entry[] {
  const entries: Entry[] = [];
  const header = /@[ \t]*([A-Za-z]+)[ \t\r\n]*([{(])/g;

  for (let match = header.exec(text); match !== null; match = header.exec(text)) {
    // These three have no fields. What is written inside a comment is walked
    // all the same: an entry commented out still says where its file is.
    if (/^(?:string|preamble|comment)$/i.test(match[1] ?? "")) continue;

    // An address in a sentence followed by a bracket is written the same way as
    // an entry in round brackets, and only the entry begins a line.
    if (
      match[2] === "(" &&
      !/(?:^|[\n})])[ \t]*$/.test(text.slice(Math.max(0, match.index - 40), match.index))
    ) {
      continue;
    }

    const opened = header.lastIndex;
    const bound = nextHeader(text, opened);
    const key = matchAt(/([^,{}=]*),/y, text, opened);
    const body = opened + (key?.[0].length ?? 0);
    if (key === null && matchAt(FIELD, text, opened) === null) continue;

    const closer = match[2] === "{" ? "}" : ")";
    const read = readFields(text, body, bound, closer);
    entries.push({
      from: match.index,
      key: (key?.[1] ?? "").trim(),
      body,
      fields: read.fields,
    });
    header.lastIndex = Math.max(opened, read.at);
  }
  return entries;
}

const FIELD = /\s*([^\s=,{}()"#]+)\s*=\s*/y;

function matchAt(pattern: RegExp, text: string, at: number): RegExpExecArray | null {
  pattern.lastIndex = at;
  return pattern.exec(text);
}

/** Where the next entry begins on a line of its own, or the end of the text. */
function nextHeader(text: string, from: number): number {
  const next = /\n[ \t]*@[ \t]*[A-Za-z]+[ \t]*[{(][^,{}=\n]*,/g;
  next.lastIndex = from;
  return next.exec(text)?.index ?? text.length;
}

/** Where the next line that begins a field starts, or `bound`. */
function nextFieldLine(text: string, from: number, bound: number): number {
  const line = /\n[ \t]*[A-Za-z][\w:+.-]*[ \t]*=/g;
  line.lastIndex = from;
  const index = line.exec(text)?.index ?? bound;
  return Math.min(index, bound);
}

function readFields(
  text: string,
  from: number,
  bound: number,
  closer: string,
): { readonly fields: readonly Field[]; readonly at: number } {
  const fields: Field[] = [];
  let at = from;
  while (at < bound) {
    at += matchAt(/[\s,]*/y, text, at)?.[0].length ?? 0;
    if (at >= bound || text[at] === closer) break;

    const name = matchAt(FIELD, text, at);
    if (name === null) {
      // Something that is not a field. An entry still open goes on below it.
      const next = nextFieldLine(text, at, closingOf(text, at, bound, closer));
      if (
        next >= bound ||
        !/^\n[ \t]*[A-Za-z][\w:+.-]*[ \t]*=/.test(text.slice(next, next + 200))
      ) {
        break;
      }
      at = next;
      continue;
    }

    const start = at + name[0].length;
    const to = valueEnd(text, start, bound) ?? nextFieldLine(text, start, bound);
    const end = to + (matchAt(/\s*,/y, text, to)?.[0].length ?? 0);
    fields.push({ name: (name[1] ?? "").toLowerCase(), from: at, to, end });
    at = Math.max(end, at + 1);
  }
  return { fields, at };
}

/** Where the entry opened before `from` closes, counting braces from inside it. */
function closingOf(text: string, from: number, bound: number, closer: string): number {
  let depth = 0;
  for (let at = from; at < bound; at += 1) {
    const character = text[at];
    if (depth === 0 && character === closer) return at;
    if (character === "{") depth += 1;
    else if (character === "}") depth -= 1;
  }
  return bound;
}

/** The end of a value: one part, or several joined by `#`. */
function valueEnd(text: string, from: number, bound: number): number | null {
  let at = from;
  for (;;) {
    const end = partEnd(text, at, bound);
    if (end === null) return null;
    const joined = matchAt(/\s*#\s*/y, text, end);
    if (joined === null) return end;
    at = end + joined[0].length;
  }
}

function partEnd(text: string, from: number, bound: number): number | null {
  const opening = text[from];
  if (opening === "{") {
    /*
     * BibTeX counts every brace, and people write `\{` in an abstract expecting
     * it not to count. Both files exist, and what follows says which this is.
     */
    for (const escapes of [false, true]) {
      const end = bracedEnd(text, from, bound, escapes);
      if (end !== null && isFollowed(text, end)) return end;
    }
    return null;
  }
  if (opening === '"') return quotedEnd(text, from, bound);
  const bare = matchAt(/[^\s,#{}()"]+/y, text, from);
  return bare === null ? null : from + bare[0].length;
}

function bracedEnd(
  text: string,
  from: number,
  bound: number,
  escapes: boolean,
): number | null {
  // From one brace to the next rather than letter by letter: an abstract is
  // hundreds of letters between two braces, and a library has thousands.
  const mark = escapes ? /\\[^]|[{}]/g : /[{}]/g;
  mark.lastIndex = from;
  let depth = 0;
  for (let match = mark.exec(text); match !== null; match = mark.exec(text)) {
    if (match.index >= bound) return null;
    if (match[0] === "{") depth += 1;
    else if (match[0] === "}") {
      depth -= 1;
      if (depth === 0) return match.index + 1;
    }
  }
  return null;
}

/** The quotation mark that closes the value: outside braces, and followed. */
function quotedEnd(text: string, from: number, bound: number): number | null {
  for (const counting of [true, false]) {
    let depth = 0;
    for (let at = from + 1; at < bound; at += 1) {
      const character = text[at];
      if (counting && character === "{") depth += 1;
      else if (counting && character === "}") depth -= 1;
      else if (character === '"' && depth === 0 && isFollowed(text, at + 1))
        return at + 1;
    }
  }
  return null;
}

/** Whether what comes next is what may come after a value. */
function isFollowed(text: string, at: number): boolean {
  return matchAt(/\s*(?:[,})#]|[A-Za-z][\w:+.-]*\s*=)/y, text, at) !== null;
}
