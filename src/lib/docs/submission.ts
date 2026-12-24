import {
  type BufferItem,
  type SubmitDocument,
  type SubmitJobRequest,
  sendableVenue,
} from "@/lib/domain";

import { astralIndex } from "@/lib/anchor/units";

import { forgetEdits } from "./edits";
import { withholdPrivateFields } from "./private-fields";
import { docRegistry } from "./registry";
import { recordSnapshot } from "./snapshot";
import { sha256Hex } from "./units";

/**
 * Assembling what will be sent. It lives here because this is where the text
 * registry lives: the registry is joined to the API at the moment of sending
 * and nowhere else, and putting this in a feature would mean handing document
 * text to a screen.
 *
 * The text goes out verbatim. Nothing is normalised on the way: the person gets
 * the file back, several checks look for exactly the characters a tidy-up would
 * remove, and every offset in the answer is counted over this string. The one
 * thing kept back is what a reference manager wrote into a bibliography about
 * the person rather than the work, and it is blanked in place, so the sent text
 * and the document stay the same length and share every offset.
 */
export type Submission = {
  readonly request: SubmitJobRequest;
  /**
   * SHA-256 over a short string of docId:textSha256 pairs together with the
   * modules and the options. Not the same hash as `textSha256`: that one is
   * about a single document and travels to the server, this one is about the
   * whole submission and travels nowhere. Removing a tick changes this and
   * leaves that alone.
   */
  readonly payloadHash: string;
};

export async function buildSubmission(
  items: readonly BufferItem[],
  locale: string,
): Promise<Submission | null> {
  const documents: SubmitDocument[] = [];

  for (const item of items) {
    const content = docRegistry.get(item.id);
    if (content === undefined) continue;

    // Only the companions of the checks that are actually running. A companion
    // named for a check the person then unticked would send a document nothing
    // in the job reads.
    const uses = [
      ...new Set(
        item.checks.flatMap((moduleId) => {
          const companion = item.companions[moduleId];
          return companion === undefined ? [] : [companion];
        }),
      ),
    ];

    const text = withholdPrivateFields(content.text);
    const textSha256 = await sha256Hex(text);
    const docSha256 = text === content.text ? textSha256 : await sha256Hex(content.text);
    /*
     * One walk of the text answers both questions. The index says where the
     * characters that take two units of a string are, which is what an answer's
     * offsets are converted through; the length in code points is the length of
     * the string less the number of those characters, and the subtraction is
     * only right because canonicalisation has already been through the text and
     * left no unpaired halves in it.
     */
    const astral = astralIndex(text);
    const cpLength = text.length - (astral?.length ?? 0);
    /*
     * Kept before the request is built, and kept for every document that goes
     * out. When the answer comes back declaring what the server counted over,
     * this is the only thing left to compare it with: the text itself may have
     * been corrected since, and its hash then answers a different question.
     */
    recordSnapshot(item.id, { textSha256, docSha256, cpLength, astral });
    // And the counting of what is typed from here on starts over: what has to
    // be caught up with is the edits made after this text left, not before.
    forgetEdits(item.id);

    documents.push({
      docId: item.id,
      // The raw name: sanitisation is a rule about how a name is shown.
      name: item.rawName,
      role: item.role,
      format: item.sourceFormat,
      checks: item.checks,
      ...(uses.length === 0 ? {} : { uses }),
      options: item.options,
      text,
      textSha256,
      cpLength,
      // A venue whose requirements never arrived is not a venue for the check:
      // what PreSubmit reads is the text, and there is none. A profile from the
      // list carries no text at all - the server has read that venue already.
      ...(sendableVenue(item.venue) === undefined ? {} : { venue: item.venue }),
      ...(content.meta === undefined ? {} : { meta: content.meta }),
    });
  }

  if (documents.length === 0) return null;

  const request: SubmitJobRequest = { documents, locale };
  return { request, payloadHash: await hashOf(request) };
}

/**
 * The texts a check reads without being run on them, added to the set that is
 * sent. They travel with an empty `checks`: the job carries the bibliography so
 * that BibCheck can see which entries the manuscript cites, the glossary file
 * so that Glossary leaves the declared acronyms alone, and the venue's
 * requirements so that PreSubmit has something to check against. The plan on
 * each card has already said that this is what will happen.
 */
export function withCompanions(
  running: readonly BufferItem[],
  all: readonly BufferItem[],
): readonly BufferItem[] {
  const sent = new Set(running.map((item) => item.id));
  const extra: BufferItem[] = [];
  const take = (id: string | undefined): void => {
    if (id === undefined || sent.has(id)) return;
    const companion = all.find((candidate) => candidate.id === id);
    if (companion === undefined) return;
    sent.add(id);
    extra.push({ ...companion, checks: [] });
  };
  for (const item of running) {
    for (const moduleId of item.checks) take(item.companions[moduleId]);
    if (item.checks.includes("presubmit")) take(item.venue?.docId);
  }
  return [...running, ...extra];
}

/**
 * Computed over the pairs rather than over the megabytes of text: the document
 * hashes have already been taken for the submission, so there is no second pass
 * over the text. A hash beats a version counter here, because an edit and its
 * undo give back the same body and therefore the same key.
 */
async function hashOf(request: SubmitJobRequest): Promise<string> {
  const parts = request.documents.map(
    (document) =>
      `${document.docId}:${document.textSha256}:${[...document.checks].sort().join(",")}` +
      `:${[...(document.uses ?? [])].sort().join(",")}` +
      `:${JSON.stringify(document.options)}` +
      // A profile from the list travels as an id and no text, so choosing
      // another venue for the same manuscript changes nothing else here; it is
      // a different check all the same, and has to be a different key.
      `:${document.venue?.kind ?? ""}:${document.venue?.venueId ?? document.venue?.docId ?? ""}`,
  );
  return sha256Hex([...parts, request.locale].join("|"));
}
