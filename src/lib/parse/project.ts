import { decode } from "@/lib/docs/canonical";
import { limits } from "@/lib/docs/limits";

import { isParseFailure } from "./failure";
import { unpack } from "./zip";

/**
 * A LaTeX project brought as one archive - what Overleaf hands out under
 * Menu, Download, Source - put back together into the texts a check reads: the
 * main file with every file it includes written in at the place it is
 * included, and the bibliographies it names.
 *
 * It all happens here, in the browser, under the same ceilings as a Word
 * container: the server receives text, as it does from every other format, and
 * never a stranger's archive.
 */
export type LatexProject = {
  /** The main file's path inside the archive, which also names the document. */
  readonly main: string;
  /** The main file with every included file written in. */
  readonly text: string;
  /** How many files of the archive the text was put together from. */
  readonly joined: number;
  /** The bibliographies the project names, each with its path and text. */
  readonly bibliographies: readonly { readonly path: string; readonly text: string }[];
  /**
   * Files the main file includes that the archive does not hold, as they are
   * written in the source. A check of the text without them is a check of part
   * of the work, so the card names them.
   */
  readonly missing: readonly string[];
};

export type ProjectRefusal =
  | { readonly code: "PROJECT_UNREADABLE" }
  | { readonly code: "PROJECT_NO_MAIN" }
  | { readonly code: "PROJECT_TOO_LARGE"; readonly limit: number };

export type ProjectAnswer =
  | { readonly ok: true; readonly project: LatexProject }
  | { readonly ok: false; readonly refusal: ProjectRefusal };

const DOCUMENT_CLASS = /^[^%\n]*\\documentclass\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/m;
const DOCUMENT_BEGIN = /^(?:[^%\n]|\\%)*?\\begin\s*\{document\}/m;
const DOCUMENT_END = /^(?:[^%\n]|\\%)*?(\\end\s*\{document\})/m;

/** Classes of a part of a work: a chapter or a figure that also builds alone. */
const PART_CLASSES = new Set(["subfiles", "standalone"]);

/**
 * The commands a project is held together by, found in one pass over the
 * source. The first two alternatives take an escaped character and a comment
 * whole, so `50\% \input{a}` is read as an inclusion and `% \input{a}` is
 * not, and any number of commands on one line are each found.
 *
 * Groups: the command with one name, that name in braces, that name bare
 * (`\input chapter`); then the command with a folder, the folder, the name.
 */
const INCLUDE =
  /\\[%\\]|%[^\n]*|\\(input|include|subfile)(?![A-Za-z@])\s*(?:\{([^{}]*)\}|([^\s{}%\\#]+))|\\(import|subimport|inputfrom|subinputfrom|includefrom|subincludefrom)(?![A-Za-z@])\*?\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g;
const BIBLIOGRAPHY =
  /\\[%\\]|%[^\n]*|\\(?:bibliography|addbibresource)(?![A-Za-z@])\s*(?:\[[^\]]*\])?\s*\{([^{}]*)\}/g;

/** Inclusions deeper than this are a loop the cycle check did not see, not a thesis. */
const MAX_DEPTH = 16;

/** The parts of an archive a project is read from; the rest is never inflated. */
function wanted(name: string): boolean {
  if (name.startsWith("__MACOSX/") || name.endsWith("/")) return false;
  const lower = name.toLowerCase();
  return lower.endsWith(".tex") || lower.endsWith(".bib");
}

export function readLatexProject(
  bytes: Uint8Array,
  ceilings: typeof limits.archive = limits.archive,
): ProjectAnswer {
  let parts: Record<string, Uint8Array>;
  try {
    const opened = unpack(bytes, wanted, ceilings);
    // Bytes that are not an archive at all open as an archive of nothing.
    if (opened.report.entries === 0) {
      return { ok: false, refusal: { code: "PROJECT_UNREADABLE" } };
    }
    parts = opened.parts;
  } catch (cause) {
    if (isParseFailure(cause) && cause.code.startsWith("ARCHIVE_")) {
      return {
        ok: false,
        refusal: { code: "PROJECT_TOO_LARGE", limit: ceilings.maxUnpackedBytes },
      };
    }
    return { ok: false, refusal: { code: "PROJECT_UNREADABLE" } };
  }

  const files = new Map<string, string>();
  for (const [name, data] of Object.entries(parts)) {
    // Read the way a file dropped on its own is: an old project is often not
    // in UTF-8, and its accented letters have to survive being in an archive.
    files.set(normalise(name), decode(data).text);
  }

  const main = mainFileOf(files);
  if (main === null) return { ok: false, refusal: { code: "PROJECT_NO_MAIN" } };

  const root = directoryOf(main);
  const assembly: Assembly = {
    files,
    root,
    used: new Set([main]),
    missing: new Set(),
    room: limits.maxBufferChars,
  };
  const text = inline(files.get(main) ?? "", root, assembly, [main]);
  if (assembly.room < 0) {
    return {
      ok: false,
      refusal: { code: "PROJECT_TOO_LARGE", limit: limits.maxBufferChars },
    };
  }

  return {
    ok: true,
    project: {
      main,
      text,
      joined: assembly.used.size,
      bibliographies: bibliographiesOf(text, root, files),
      missing: [...assembly.missing],
    },
  };
}

/**
 * The file that starts the document. Of the files that declare a document
 * class, one that is a whole work wins over a chapter or a figure that only
 * builds alone as well; then the one called `main.tex`, then the one nearest
 * the root, then the first by name.
 */
function mainFileOf(files: ReadonlyMap<string, string>): string | null {
  const classes = new Map<string, string>();
  for (const [name, source] of files) {
    if (!name.toLowerCase().endsWith(".tex")) continue;
    const found = DOCUMENT_CLASS.exec(source);
    if (found !== null) classes.set(name, (found[1] ?? "").trim());
  }
  const candidates = [...classes.keys()];
  const isPart = (name: string): boolean => PART_CLASSES.has(classes.get(name) ?? "");
  if (candidates.length === 0) return null;
  candidates.sort((left, right) => {
    const byWhole = Number(isPart(left)) - Number(isPart(right));
    if (byWhole !== 0) return byWhole;
    const byName =
      Number(baseName(right) === "main.tex") - Number(baseName(left) === "main.tex");
    if (byName !== 0) return byName;
    const byDepth = left.split("/").length - right.split("/").length;
    return byDepth !== 0 ? byDepth : left.localeCompare(right);
  });
  return candidates[0] ?? null;
}

/** What putting one project together reads from and keeps count of. */
type Assembly = {
  readonly files: ReadonlyMap<string, string>;
  /** The main file's folder, which LaTeX runs in. */
  readonly root: string;
  readonly used: Set<string>;
  readonly missing: Set<string>;
  /**
   * Characters that may still be written in, out of all the text the product
   * holds at once. The archive's own ceilings do not cover this: a few small
   * files that each include the next one many times over multiply into a text
   * of any size.
   */
  room: number;
};

/**
 * Writes each included file in at the place it is included, recursively, the
 * way LaTeX reads it: a path is taken from the folder an `\import` moved into,
 * then from the main file's folder, and `.tex` is added when the source leaves
 * it off. A file already on the way down is not opened again, so a project that
 * includes itself ends rather than spins.
 */
function inline(
  source: string,
  folder: string,
  assembly: Assembly,
  chain: readonly string[],
): string {
  if (chain.length > MAX_DEPTH) return source;
  const { files, root, used, missing } = assembly;
  return source.replace(
    INCLUDE,
    (
      whole: string,
      command: string | undefined,
      braced: string | undefined,
      bare: string | undefined,
      moving: string | undefined,
      into: string | undefined,
      name: string | undefined,
      at: number,
    ) => {
      // An escaped character or a comment, left as the author wrote it.
      if (command === undefined && moving === undefined) return whole;
      // Only `\input` takes a name without braces.
      if (bare !== undefined && command !== "input") return whole;

      const target = unquoted(
        moving === undefined ? (braced ?? bare ?? "") : `${into ?? ""}/${name ?? ""}`,
      );
      // `#1` is the parameter of a macro being defined, not a file.
      if (target === "" || target.includes("#")) return whole;

      const bases = moving?.startsWith("sub") === false ? [root] : [folder, root];
      const path = resolve([...bases, ""], target, files);
      if (path === null) {
        missing.add(target);
        return whole;
      }
      if (chain.includes(path) || assembly.room < 0) return whole;

      const body = bodyOf(files.get(path) ?? "");
      assembly.room -= body.length;
      if (assembly.room < 0) return whole;
      used.add(path);

      // `\import` and `\subfile` read what the file includes from its own folder.
      const next =
        moving !== undefined || command === "subfile" ? directoryOf(path) : folder;
      const included = inline(body, next, assembly, [...chain, path]);
      // The end of a file ends its line, so a comment on its last line does not
      // reach over what the including line says next.
      const after = source.charAt(at + whole.length);
      const ends = included.endsWith("\n") || after === "" || /[\r\n]/.test(after);
      return ends ? included : `${included}\n`;
    },
  );
}

/**
 * What a file brings when it is included. A chapter that also builds alone has
 * a preamble and an end of its own; written into the middle of the work, that
 * end would stop everything after it from being read.
 */
function bodyOf(source: string): string {
  if (!DOCUMENT_CLASS.test(source)) return source;
  const begin = DOCUMENT_BEGIN.exec(source);
  if (begin === null) return source;
  const body = source.slice(begin.index + begin[0].length);
  const end = DOCUMENT_END.exec(body);
  if (end === null) return body;
  return body.slice(0, end.index + end[0].length - (end[1] ?? "").length);
}

/** A file name with the quotes LaTeX allows around one taken off. */
function unquoted(name: string): string {
  return name.replaceAll('"', "").trim();
}

/** The bibliography files the text names, or every `.bib` when it names none it holds. */
function bibliographiesOf(
  text: string,
  root: string,
  files: ReadonlyMap<string, string>,
): readonly { readonly path: string; readonly text: string }[] {
  const named: string[] = [];
  for (const match of text.matchAll(BIBLIOGRAPHY)) {
    for (const part of (match[1] ?? "").split(",")) {
      const target = unquoted(part);
      if (target === "") continue;
      const path = resolve([root, ""], target, files, ".bib");
      if (path !== null) named.push(path);
    }
  }
  const paths =
    named.length > 0
      ? [...new Set(named)]
      : [...files.keys()].filter((name) => name.toLowerCase().endsWith(".bib")).sort();
  return paths.map((path) => ({ path, text: files.get(path) ?? "" }));
}

/** The file a name stands for, looked for in each folder in turn. */
function resolve(
  folders: readonly string[],
  target: string,
  files: ReadonlyMap<string, string>,
  extension = ".tex",
): string | null {
  for (const folder of folders) {
    const path = normalise(`${folder}/${target}`);
    for (const candidate of [path, `${path}${extension}`]) {
      if (files.has(candidate)) return candidate;
    }
  }
  return null;
}

/** A path with `./` and `..` worked out and the separators made forward slashes. */
function normalise(path: string): string {
  const out: string[] = [];
  for (const part of path.replaceAll("\\", "/").split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}

function directoryOf(path: string): string {
  const at = path.lastIndexOf("/");
  return at === -1 ? "" : path.slice(0, at);
}

function baseName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1).toLowerCase();
}
