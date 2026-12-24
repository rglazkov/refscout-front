import { z } from "zod";

/**
 * The cover of a blog post, as the post's own file describes it.
 *
 * A cover is set rather than drawn: a sign from the subject of the post in the
 * serif, very large, and an editor's pencil over it. That is what lets a post
 * bring its cover along as three short lines of text - no picture to make, to
 * store or to keep in two themes - and still have one of its own.
 */

/** The ground of a cover. Each is a colour token of the same name. */
export const coverTones = ["peach", "blue", "ink", "pink", "paper"] as const;
export type CoverTone = (typeof coverTones)[number];

/** What the pencil does to the sign. */
export const coverMarks = [
  "underline",
  "wave",
  "circle",
  "arrow",
  "insert",
  "bubble",
] as const;
export type CoverMark = (typeof coverMarks)[number];

/** Past this a sign is a word, and a word is what the title is for. */
const SIGN_CHARS = 8;
/** One to three signs: more rows than that no longer read across a room. */
const SIGN_ROWS = 3;
const NOTE_CHARS = 32;

export const coverSchema = z.strictObject({
  /**
   * The sign, or a list of up to three. One is written as plain text; a list is
   * drawn as a checked column - every row ticked, the last one ringed.
   */
  sign: z.preprocess(
    (value) => (typeof value === "string" ? [value] : value),
    z.array(z.string().min(1).max(SIGN_CHARS)).min(1).max(SIGN_ROWS),
  ),
  /** A few words in pencil beside the sign. */
  note: z.string().min(1).max(NOTE_CHARS).optional(),
  mark: z.enum(coverMarks).optional(),
  tone: z.enum(coverTones).optional(),
});

export type Cover = {
  readonly sign: readonly string[];
  readonly note?: string;
  readonly mark: CoverMark;
  readonly tone: CoverTone;
};

/**
 * The cover a post ends up with. Whatever the file leaves out is filled in, up
 * to a post that says nothing about its cover at all: it gets the first letter
 * of its title, underlined, which is a cover in any language.
 */
export function resolveCover(
  written: z.infer<typeof coverSchema> | undefined,
  title: string,
  tone: CoverTone,
): Cover {
  const initial = /[\p{L}\p{N}]/u.exec(title)?.[0]?.toUpperCase() ?? "¶";
  const note = written?.note;
  return {
    sign: written?.sign ?? [initial],
    mark: written?.mark ?? (note === undefined ? "underline" : "insert"),
    tone,
    ...(note === undefined ? {} : { note }),
  };
}

/** The ground after this one, for a post that names none. */
export function nextTone(previous: CoverTone | undefined): CoverTone {
  const at = previous === undefined ? -1 : coverTones.indexOf(previous);
  return coverTones[(at + 1) % coverTones.length] ?? coverTones[0];
}
