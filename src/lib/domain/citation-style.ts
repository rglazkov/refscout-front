/**
 * The citation styles a bibliography can be written out in, and the two kinds
 * of file a formatted list is saved as.
 *
 * Five styles, because they are the five a reader of a thesis committee, a
 * journal or a conference is most likely to ask for: APA in psychology and the
 * social sciences, IEEE in engineering and computing, Vancouver in medicine,
 * Chicago in history and the humanities, MLA in literature and languages.
 *
 * The list lives in the domain because both sides of the worker boundary need
 * it: the menu names the styles, and the worker holds the style files.
 */
export const citationStyles = ["apa", "ieee", "vancouver", "chicago", "mla"] as const;

export type CitationStyle = (typeof citationStyles)[number];

/**
 * A formatted list is saved as Word, which keeps the italics and the order of
 * the fields a style asks for, or as plain text for pasting into anything.
 */
export const styledExtensions = ["docx", "txt"] as const;

export type StyledExtension = (typeof styledExtensions)[number];

export function isCitationStyle(value: string): value is CitationStyle {
  return (citationStyles as readonly string[]).includes(value);
}

export function isStyledExtension(value: string): value is StyledExtension {
  return (styledExtensions as readonly string[]).includes(value);
}

/**
 * A formatted list as one entry of a download menu: the style and the file it
 * is saved as, written `apa.docx`. Every other entry of the menu is a bare
 * extension, so the dot is what tells the two kinds apart.
 */
export type StyledTarget = `${CitationStyle}.${StyledExtension}`;

export function styledTarget(
  style: CitationStyle,
  extension: StyledExtension,
): StyledTarget {
  return `${style}.${extension}`;
}

export function readStyledTarget(
  target: string,
): { readonly style: CitationStyle; readonly extension: StyledExtension } | null {
  const [style, extension, ...rest] = target.split(".");
  if (rest.length > 0 || style === undefined || extension === undefined) return null;
  return isCitationStyle(style) && isStyledExtension(extension)
    ? { style, extension }
    : null;
}
