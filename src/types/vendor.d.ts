/**
 * The packages whose types do not reach the entry point we actually import -
 * a browser build named by its path, a bundle that ships none at all. Each is
 * declared here rather than silenced at the call site, so that a wrong call is
 * still a type error.
 */

/**
 * pdf.js in one thread. Importing the worker module registers its message
 * handler on `globalThis`, which is what lets `getDocument` run without
 * spawning a second worker inside the one we are already in.
 */
declare module "pdfjs-dist/legacy/build/pdf.worker.mjs" {
  export const WorkerMessageHandler: unknown;
}

/**
 * mammoth's browser bundle. Its types are written for the package entry, and
 * they describe the same functions.
 */
declare module "mammoth/mammoth.browser.js" {
  import mammoth from "mammoth";
  export default mammoth;
}

/**
 * The DOM implementation the Word conversion runs on. Its own declaration is
 * written for the package's former name, so the current one is declared here.
 */
declare module "@mixmark-io/domino" {
  const domino: {
    createDocument: (html?: string, force?: boolean) => Document;
  };
  export default domino;
}

/** Turndown's GFM rules: tables, strikethrough, task lists. */
declare module "@joplin/turndown-plugin-gfm" {
  import type TurndownService from "turndown";
  export const gfm: TurndownService.Plugin;
  export const tables: TurndownService.Plugin;
  export const strikethrough: TurndownService.Plugin;
  export const taskListItems: TurndownService.Plugin;
}

/**
 * The Word assembler's browser bundle. Its types are written for the package
 * entry and describe the same function; naming the browser build is what keeps
 * the bundler from reaching for the Node one, which brings a file system with
 * it. What comes back is whatever that build had to hand - an `ArrayBuffer`, a
 * `Blob` or a `Buffer` - and the caller settles it into bytes.
 */
declare module "@turbodocx/html-to-docx/dist/html-to-docx.browser.esm.js" {
  const HTMLtoDOCX: (
    html: string,
    headerHtml?: string | null,
    options?: Record<string, unknown>,
    footerHtml?: string | null,
  ) => Promise<unknown>;
  export default HTMLtoDOCX;
}

/**
 * citation-js, which ships no types. Three things are used of it: its input
 * chain, its output formatter, and the registers its CSL plugin keeps styles and
 * locales in. Those are what is declared, and a call to anything else is a type
 * error rather than `any`.
 *
 * `chainLink` stops at the entries a BibTeX file holds, before they are
 * converted into anything: it is what answers "where are the entries and what
 * are they called". `chain` runs the whole of it and gives the entries back in
 * CSL, which is the shape that has the fields in it - and that is what a
 * conversion into another bibliographic format needs.
 */
declare module "@citation-js/core" {
  export const plugins: {
    readonly input: {
      readonly chainLink: (
        input: string,
        options?: { readonly forceType?: string },
      ) => unknown;
      readonly chain: (
        input: string,
        options?: {
          readonly forceType?: string;
          readonly generateGraph?: boolean;
          readonly strict?: boolean;
        },
      ) => unknown;
    };
    readonly output: {
      /**
       * `bibliography` is the CSL plugin's formatter: it sets the entries in the
       * named style and hands back one string, or one string per entry.
       */
      readonly format: (
        name: "bibliography",
        data: readonly Record<string, unknown>[],
        options: {
          readonly template: string;
          readonly lang: string;
          readonly format: "html" | "text";
          readonly asEntryArray?: boolean;
        },
      ) => unknown;
    };
    readonly config: {
      readonly get: (plugin: "@csl") => {
        readonly styles: CslRegister;
        readonly locales: CslRegister;
      };
    };
  };

  /** A named store of CSL files; adding under a name that exists replaces it. */
  type CslRegister = {
    readonly add: (name: string, xml: string) => void;
    readonly has: (name: string) => boolean;
  };
}

/** The BibTeX reader for citation-js. Imported for its effect: it registers itself. */
declare module "@citation-js/plugin-bibtex";

/**
 * The CSL formatter for citation-js, which brings the citeproc engine with it.
 * Imported for its effect: it registers itself.
 */
declare module "@citation-js/plugin-csl";

/**
 * A citation style or a CSL locale, imported as its text. The files are kept in
 * the repository as the style authors publish them, and the worker builder reads
 * them as strings, so the worker that formats a bibliography never fetches one.
 */
declare module "*.csl" {
  const xml: string;
  export default xml;
}

declare module "*.xml" {
  const xml: string;
  export default xml;
}

/**
 * A font file, imported for its bytes.
 *
 * The four faces the findings report is set in are built into the worker that
 * writes it rather than fetched: that worker sees whole manuscripts, and the
 * rule it lives under is that nothing which sees a manuscript can reach the
 * network at all. The builder is told to read a `.ttf` as bytes, and this says
 * so to the type checker.
 */
declare module "*.ttf" {
  const bytes: Uint8Array;
  export default bytes;
}
