import { downloadName } from "@/lib/docs";
import { writeReportPdf } from "@/workers";

import { download, mediaTypeFor } from "./download";

/**
 * A verification receipt, with every word on it already chosen.
 *
 * The receipt is the BibCheck answer for one bibliography put on paper: every
 * entry, what was concluded about it, and every database that was asked with
 * what that database said. It is drawn in the worker that draws the findings
 * report, and like the report it arrives there as a finished structure - the
 * screen has the dictionary and the person's text, and the writer has neither.
 *
 * Nothing in it names the document. A receipt is something a person sends to a
 * supervisor or attaches to a submission, and the name of their file in it, or
 * in the properties of the PDF, says more than they meant to send.
 */
export type ReceiptTone = "ok" | "critical" | "warning" | "muted";

export type ReceiptSource = {
  /** The database, by the name the dictionary gives it. */
  readonly name: string;
  /** What it answered, in a word: found, not found, did not answer. */
  readonly answer: string;
  /** The work's record there, when it was found and the address is safe to link. */
  readonly url: string | null;
};

export type ReceiptEntry = {
  /** The verdict in a word, or null for a verdict this release does not name. */
  readonly verdict: string | null;
  /** What the check adds to the verdict in a sentence, when it adds anything. */
  readonly note: string | null;
  readonly tone: ReceiptTone;
  /**
   * The entry exactly as the person's bibliography has it, or - when the entry
   * could not be found in the text as it stands - the key it is cited by.
   */
  readonly text: string;
  /** Which face the text is set in: the reading face for an entry, mono for a key. */
  readonly face: "serif" | "mono";
  readonly doi: string | null;
  readonly sources: readonly ReceiptSource[];
  readonly openCopy: string | null;
};

export type ReceiptDoc = {
  /** "Verification receipt": the heading, and the only thing in the file's properties. */
  readonly title: string;
  readonly brand: { readonly name: string; readonly url: string };
  readonly checked: { readonly label: string; readonly value: string };
  readonly code: { readonly label: string; readonly value: string };
  /** The verdicts counted in one line, numbers and all. */
  readonly counts: string;
  /**
   * The signed address of the confirmation page, which is what the QR code
   * holds; a check that came without one gets a receipt without a code.
   */
  readonly verifyUrl: string | null;
  readonly entries: readonly ReceiptEntry[];
  readonly labels: {
    readonly doi: string;
    readonly openCopy: string;
    /** The running head over every page after the first. */
    readonly runningHead: string;
    /** The running foot, with `{page}` and `{total}` left in it. */
    readonly pageNumbers: string;
  };
};

/**
 * The receipt, written into a PDF in the worker and handed to the browser as a
 * download, the way every file of this product is handed over.
 */
export async function downloadReceipt(input: {
  readonly receipt: ReceiptDoc;
  readonly fileName: string;
  readonly producer: string;
}): Promise<void> {
  const bytes = await writeReportPdf({
    receipt: input.receipt,
    producer: input.producer,
  });
  download(bytes, downloadName(input.fileName, "", "pdf"), mediaTypeFor("pdf"));
}
