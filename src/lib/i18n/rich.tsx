import type { ReactNode } from "react";

/**
 * The tags a dictionary sentence may carry, and what each one draws.
 *
 * The accent of a serif heading is written into the sentence itself - "Check
 * your manuscript <em>before</em> you submit" - rather than glued together in
 * the component from three keys, because which word carries the stress is a
 * decision of the language, and a translation has to be free to move it. Pass
 * this to `t.rich` wherever such a sentence is shown.
 */
export const richTags = {
  em: (chunks: ReactNode) => <em>{chunks}</em>,
} as const;

const EM = /<em>(.*?)<\/em>/g;

/**
 * The same accent in a heading that comes from a content file rather than from
 * the dictionary: the front matter of a page writes its title with `<em>`
 * around the stressed words, and this draws them. Nothing else is read as
 * markup - the text is shown as text.
 */
export function accented(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(EM)) {
    const at = match.index;
    if (at > last) parts.push(text.slice(last, at));
    parts.push(<em key={at}>{match[1]}</em>);
    last = at + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/** The title with its accent marks taken out, for the tab and the search result. */
export function unaccented(text: string): string {
  return text.replace(EM, "$1");
}
