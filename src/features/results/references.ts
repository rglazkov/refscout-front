import { docRegistry } from "@/lib/docs";
import { type Anchor, type CheckedReference, type Place, isResolved } from "@/lib/domain";

/**
 * A checked entry of a bibliography as the screen and the receipt name it: the
 * key it is cited by, its text as the person's own copy has it, and where that
 * text stands.
 *
 * The text is never the server's. The module points at the entry, and the entry
 * is read out of the copy in this browser through that pointer - so the row and
 * the receipt say exactly what the person's bibliography says, character for
 * character.
 */
export type Entry = {
  readonly key?: string;
  readonly text?: string;
  readonly range?: { readonly docId: string; readonly from: number; readonly to: number };
};

export function entryOf(places: readonly Place[], anchor: Anchor | undefined): Entry {
  const place = places.find(
    (candidate) => isResolved(candidate) && candidate.range !== undefined,
  );
  const key = place?.bibkey ?? (anchor?.kind === "bibkey" ? anchor.bibkey : undefined);
  const source = place === undefined ? undefined : docRegistry.get(place.docId)?.text;

  if (place?.range !== undefined && source !== undefined && !place.edited) {
    const from = Math.min(place.range.from, source.length);
    const to = Math.min(place.range.to, source.length);
    const text = source.slice(from, to);
    return {
      ...(key === undefined ? {} : { key }),
      ...(text === "" ? {} : { text }),
      range: { docId: place.docId, from, to },
    };
  }

  // Not found in the text as it stands: the entry is named by what the module
  // itself said about where it was - its key, or the words it quoted.
  const quote =
    anchor?.kind === "range" || anchor?.kind === "quote" ? anchor.quote : undefined;
  return {
    ...(key === undefined ? {} : { key }),
    ...(quote === undefined || quote === "" ? {} : { text: quote }),
  };
}

/**
 * An address that may be put behind a link: `http` and `https` and nothing
 * else. Everything in a result is third-party data, and a `javascript:` URL
 * behind "Checked in Crossref" is a script with the product's name on it.
 */
export function safeUrl(url: string | undefined): string | null {
  if (url === undefined) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.href
      : null;
  } catch {
    return null;
  }
}

/**
 * What "Checked in …" links to: the record of the first source that holds the
 * work, or the DOI when that source gave no address. An entry no source holds
 * has no such line - its list of sources says where it was looked for.
 */
export function recordLinkOf(
  reference: CheckedReference,
): { readonly source: string; readonly url: string } | null {
  const found = reference.sources.find((source) => source.status === "found");
  if (found === undefined) return null;
  const url =
    safeUrl(found.url) ??
    (reference.doi === undefined ? null : `https://doi.org/${reference.doi}`);
  return url === null ? null : { source: found.source, url };
}

/**
 * The record a source offered for an entry it could not match: something close,
 * which a person has to compare by eye. An entry with fields left uncompared is
 * a different case - its work was found, and what is missing is an answer.
 */
export function similarRecordOf(
  reference: CheckedReference,
): { readonly source: string; readonly url: string } | null {
  if (reference.verdict !== "partial" || reference.notCompared !== undefined) return null;
  for (const source of reference.sources) {
    const url = safeUrl(source.url);
    if (url !== null) return { source: source.source, url };
  }
  return null;
}

/** The findings of a body that are about an entry, by the entry they are about. */
export function referenceOfIssue(
  references: readonly CheckedReference[],
): ReadonlyMap<string, CheckedReference> {
  const map = new Map<string, CheckedReference>();
  for (const reference of references) {
    for (const issueId of reference.issueIds) {
      if (!map.has(issueId)) map.set(issueId, reference);
    }
  }
  return map;
}
