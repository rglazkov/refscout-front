import { type Job, type JobDocument, type ModuleResult, resultKey } from "@/lib/domain";

/** Fewer entries than this is not a reference list worth a celebration. */
const FEWEST = 3;

/**
 * The findings that may stand beside a full match. An offered DOI is about an
 * entry that was verified without one, so it takes nothing back. Every other
 * finding of the check, whatever its severity and including a code this release
 * does not know, is something left open.
 */
const HARMLESS: readonly string[] = ["REFERENCE_DOI_FOUND"];

/**
 * How many references a finished check confirmed, when it confirmed every one of
 * them; `null` in every other case.
 *
 * The answer goes on the screen as "All N references match the records", so
 * whatever is not known counts against it: a check that was cancelled or failed
 * in part, a list that was cut at the limit, an entry that could not be read, a
 * field that was not compared. With several documents in the job every one that
 * was checked has to pass.
 */
export function allMatched(job: Job | null): number | null {
  if (job === null || job.status.state !== "finished") return null;

  // A text that another document's check read - its bibliography, a glossary
  // file - is in the job with no checks of its own.
  const checked = job.status.documents.filter(
    (document) => Object.keys(document.modules).length > 0,
  );
  if (checked.length === 0) return null;

  let total = 0;
  for (const document of checked) {
    const count = matchedIn(document, job.results[resultKey(document.docId, "bibcheck")]);
    if (count === null) return null;
    total += count;
  }
  return total;
}

function matchedIn(
  document: JobDocument,
  result: ModuleResult | undefined,
): number | null {
  const status = document.modules.bibcheck;
  if (status?.state !== "ok" || status.again !== undefined) return null;
  if (result?.references === undefined || result.attempt !== status.attempt) return null;

  const { references, verification } = result;
  if (references.length < FEWEST) return null;

  // Without the server's own count nothing says that the list was read whole.
  if (
    verification === undefined ||
    verification.total !== references.length ||
    verification.checked !== references.length ||
    (result.unreadReferences?.length ?? 0) > 0
  ) {
    return null;
  }

  const open =
    references.some(
      (reference) =>
        reference.verdict !== "verified" || (reference.notCompared?.length ?? 0) > 0,
    ) ||
    result.issues.some((issue) => !HARMLESS.includes(issue.code)) ||
    (result.citations ?? []).some((citation) => citation.status === "not_in_bib");

  return open ? null : references.length;
}
