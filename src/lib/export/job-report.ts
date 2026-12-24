import { placesOfIssue } from "@/lib/anchor";
import { docRegistry, downloadName, hasEdits } from "@/lib/docs";
import { type Job, moduleIds, resultKey } from "@/lib/domain";
import { anchoringOf, documentCounts, issuesOf } from "@/lib/normalize";
import { writeReportPdf } from "@/workers";

import { download, mediaTypeFor } from "./download";
import { type PdfWording } from "./pdf/files";
import {
  buildIssueReport,
  type ReportDoc,
  type ReportInput,
  type ReportLabels,
} from "./report";

/**
 * The report over a whole job. It lives here rather than on the screen because
 * assembling a file is the one other place besides intake, the editor and the
 * API that is allowed to see the text of a document: the line numbers and the
 * quotes in the report are computed from the text the browser holds, and no
 * screen needs to hold it to ask for that.
 */
export function buildJobReport(input: {
  readonly job: Job;
  readonly fixed: ReadonlySet<string>;
  readonly ignored: ReadonlySet<string>;
  readonly title: string;
  readonly generatedAt: string;
  readonly phrase: ReportInput["phrase"];
  readonly labels: ReportLabels;
}): ReportDoc {
  return buildIssueReport({
    title: input.title,
    generatedAt: input.generatedAt,
    phrase: input.phrase,
    labels: input.labels,
    documents: input.job.status.documents.map((document) => {
      const content = docRegistry.get(document.docId);
      // Which of this document's checks read a text that is not the one we
      // hold. Their findings go in without line and page numbers, and the
      // report says why in one line.
      const unanchored = new Set(
        moduleIds.filter((module) => {
          const result = input.job.results[resultKey(document.docId, module)];
          return result !== undefined && !anchoringOf(result).anchored;
        }),
      );
      const claims = input.job.results[resultKey(document.docId, "cite")]?.claims;
      return {
        docId: document.docId,
        name: document.name,
        counts: documentCounts(document.modules),
        ...(content === undefined ? {} : { text: content.text }),
        ...(content?.pages === undefined ? {} : { pages: content.pages }),
        // Whether anything has been typed into this document since it was sent.
        // The report owes the reader that sentence: they are about to work from
        // line numbers that describe the document as the check read it, beside
        // a file that has moved on.
        editedAfterRun: hasEdits(document.docId),
        issues: moduleIds.flatMap((module) => {
          const result = input.job.results[resultKey(document.docId, module)];
          if (result === undefined) return [];
          return issuesOf(result).map((placed) => ({
            ...placed,
            places: placesOfIssue(document.docId, module, placed.issue.issueId),
          }));
        }),
        fixed: input.fixed,
        ignored: input.ignored,
        unanchored,
        ...(claims === undefined || claims.checked >= claims.total ? {} : { claims }),
      };
    }),
  });
}

/**
 * The report, written into a PDF and handed to the browser as a download.
 *
 * The writing happens in a worker: the writer and the four faces it embeds are
 * most of a megabyte, and a job over a thesis carries thousands of findings to
 * measure and draw. What comes back is the finished file, and it is put in
 * front of the person the same way every other file in this product is - a
 * Blob and a link - so there is no address anywhere from which the contents of
 * somebody's manuscript could be fetched again.
 */
export async function downloadJobReport(
  input: Parameters<typeof buildJobReport>[0] & {
    readonly fileName: string;
    readonly wording: PdfWording;
    readonly producer: string;
  },
): Promise<void> {
  const bytes = await writeReportPdf({
    doc: buildJobReport(input),
    wording: input.wording,
    producer: input.producer,
  });
  download(bytes, downloadName(input.fileName, "", "pdf"), mediaTypeFor("pdf"));
}
