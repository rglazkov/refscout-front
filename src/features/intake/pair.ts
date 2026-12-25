import { bibliographyName, namedBibliographies } from "@/lib/docs";

/**
 * The bibliography a LaTeX manuscript cites, out of the files that arrived with
 * it: the one its `\\bibliography{...}` names, or the only one there is. A
 * manuscript that came out of an archive is offered that archive's files alone;
 * loose files dropped together are offered one another.
 *
 * It answers only when the answer is not a guess. Two files the manuscript
 * names are two bibliographies and one slot, and several files with none of
 * them named could be anybody's - both are left for the person to choose on the
 * card, as before.
 */
export function bibliographyFor<Candidate extends { readonly name: string }>(
  manuscriptText: string,
  candidates: readonly Candidate[],
): Candidate | undefined {
  if (candidates.length === 0) return undefined;
  const named = namedBibliographies(manuscriptText);
  const matching = candidates.filter((candidate) =>
    named.includes(bibliographyName(candidate.name)),
  );
  if (matching.length === 1) return matching[0];
  if (matching.length > 1) return undefined;
  // Nothing matches by name: `\\bibliography{refs}` beside `references.bib`, or
  // biblatex naming a path. One file is still the one that was meant - but only
  // when the manuscript asks for a file at all.
  return candidates.length === 1 && named.length > 0 ? candidates[0] : undefined;
}
