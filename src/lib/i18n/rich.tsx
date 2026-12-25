import type { ReactNode } from "react";

/**
 * The tags a dictionary sentence may carry, and what each one draws.
 *
 * A stressed word is written into the sentence itself - "Check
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
 * The same marks in a sentence that comes from a content file rather than from
 * the dictionary: the front matter of a post writes its quotation with `<em>`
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
