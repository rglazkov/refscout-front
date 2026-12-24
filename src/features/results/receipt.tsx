"use client";

import * as React from "react";
import { CheckIcon, CopyIcon, DownloadIcon, LoaderIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { placesOfReference } from "@/lib/anchor";
import { site } from "@/lib/brand";
import {
  type CheckedReference,
  type ModuleId,
  type VerificationStamp,
  isKnownStatus,
} from "@/lib/domain";
import { downloadReceipt, type ReceiptDoc, type ReceiptTone } from "@/lib/export";

import { referenceTone, shownVerdict, verdictCounts } from "./findings-view";
import { useNoteText, useVerdictWord } from "./reference-row";
import { entryOf, safeUrl } from "./references";
import { useSourceName } from "./source-name";

/**
 * The entries of a body as they go onto a receipt: each with its own text out
 * of the person's copy, read at the moment the receipt is made, so the receipt
 * and the row on the screen say the same thing.
 */
function entriesOf(
  docId: string,
  module: ModuleId,
  references: readonly CheckedReference[],
): readonly {
  readonly reference: CheckedReference;
  readonly text: string;
  readonly face: "serif" | "mono";
}[] {
  return references.map((reference) => {
    const entry = entryOf(
      placesOfReference(docId, module, reference.referenceId),
      reference.anchor,
    );
    const text =
      entry.text ??
      entry.key ??
      reference.key ??
      reference.title ??
      reference.referenceId;
    return {
      reference,
      text,
      face: entry.text === undefined && reference.title === undefined ? "mono" : "serif",
    };
  });
}

/**
 * The DOIs a bibliography can take as they are: those of the entries the
 * sources confirmed, one per line in the order of the bibliography, each once.
 * A DOI offered for a mismatched entry is a suggestion to check by hand, so it
 * is read on that entry's row and not copied in bulk.
 */
export function verifiedDois(references: readonly CheckedReference[]): readonly string[] {
  const seen = new Set<string>();
  for (const reference of references) {
    if (reference.verdict !== "verified" || reference.doi === undefined) continue;
    seen.add(reference.doi);
  }
  return [...seen];
}

/** A sentence out of the dictionary with its placeholders left standing. */
function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

const PDF_TONE: Readonly<Record<ReturnType<typeof referenceTone>, ReceiptTone>> = {
  ok: "ok",
  critical: "critical",
  warning: "warning",
  info: "muted",
};

/**
 * The verdicts of a bibliography counted in one sentence: how many entries
 * were checked - and of how many, when the bibliography has more - then each
 * outcome that happened at least once. An outcome that did not happen is left
 * out rather than printed as a zero.
 */
export function useCountsLine(): (
  references: readonly { readonly verdict: string }[],
  total?: number,
) => string {
  const t = useTranslations("results.reference.counts");
  const format = useFormatter();
  return React.useCallback(
    (references, total) => {
      const counts = verdictCounts(references);
      const parts: string[] = [];
      const part = (count: number, word: string): void => {
        if (count > 0) parts.push(word);
      };
      part(counts.verified, t("verified", { count: counts.verified }));
      part(counts.mismatch, t("mismatch", { count: counts.mismatch }));
      part(counts.partial, t("partial", { count: counts.partial }));
      part(counts.retracted, t("retracted", { count: counts.retracted }));
      part(counts["not-found"], t("notFound", { count: counts["not-found"] }));
      part(counts.unchecked, t("unchecked", { count: counts.unchecked }));
      part(counts.unverifiable, t("unverifiable", { count: counts.unverifiable }));
      const checked =
        total !== undefined && total > references.length
          ? t("checkedOf", {
              number: format.number(references.length),
              total: format.number(total),
            })
          : t("checked", {
              count: references.length,
              number: format.number(references.length),
            });
      return parts.length === 0 ? checked : `${checked}: ${parts.join(", ")}`;
    },
    [t, format],
  );
}

/**
 * The counts line on the card, numbers in the mono face. It is what a person
 * reads before deciding whether to open the list at all.
 */
export function ReferenceCounts({
  references,
  total,
}: {
  readonly references: readonly { readonly verdict: string }[];
  readonly total?: number;
}) {
  const line = useCountsLine()(references, total);
  return (
    <p className="text-sm leading-[1.45]" data-testid="reference-counts">
      {line.split(/(\d[\d,.\u00a0\u202f]*)/).map((piece, index) =>
        /^\d/.test(piece) ? (
          <span key={index} className="font-mono tabular-nums">
            {piece}
          </span>
        ) : (
          piece
        ),
      )}
    </p>
  );
}

/**
 * The verification receipt a BibCheck card offers: a PDF made in this browser
 * from the rows of the check and the person's own bibliography. Its QR code
 * carries the signed address the check came with, which confirms the receipt
 * without anything of it leaving the browser.
 */
export function ReceiptActions({
  docId,
  module,
  verification,
  references,
}: {
  readonly docId: string;
  readonly module: ModuleId;
  readonly verification: VerificationStamp;
  readonly references: readonly CheckedReference[];
}) {
  const t = useTranslations("results.receipt");
  const reference = useTranslations("results.reference");
  const format = useFormatter();
  const verdictWord = useVerdictWord();
  const noteText = useNoteText();
  const sourceName = useSourceName();
  const countsLine = useCountsLine();
  const { code, checkedAt, total } = verification;
  const [writing, setWriting] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const dois = React.useMemo(() => verifiedDois(references), [references]);

  const copyDois = (): void => {
    void navigator.clipboard.writeText(dois.join("\n")).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  const answer = (status: string): string =>
    !isKnownStatus(status)
      ? status
      : status === "found"
        ? reference("status.found")
        : status === "not-found"
          ? reference("status.notFound")
          : reference("status.failed");

  const download = (): void => {
    if (writing) return;
    setWriting(true);
    const checked = new Date(checkedAt);
    const doc: ReceiptDoc = {
      title: t("title"),
      brand: { name: site.name, url: site.url },
      checked: {
        label: t("checkedAt"),
        value: Number.isNaN(checked.getTime())
          ? checkedAt
          : format.dateTime(checked, { dateStyle: "long", timeStyle: "short" }),
      },
      code: { label: t("code"), value: code },
      counts: countsLine(references, total),
      verifyUrl: safeUrl(verification.verifyUrl),
      entries: entriesOf(docId, module, references).map(
        ({ reference: row, text, face }) => ({
          verdict: verdictWord(row),
          note: noteText(row.note),
          tone: PDF_TONE[referenceTone(shownVerdict(row))],
          text,
          face,
          doi: row.doi ?? null,
          sources: row.sources.map((source) => ({
            name: sourceName(source.source),
            answer: answer(source.status),
            url: source.status === "found" ? safeUrl(source.url) : null,
          })),
          openCopy: safeUrl(row.openCopyUrl),
        }),
      ),
      labels: {
        doi: reference("doi"),
        openCopy: reference("openCopy"),
        runningHead: t("runningHead", { code }),
        // Asked for unformatted: the page numbers are not known until the
        // writer has laid out the last page.
        pageNumbers: asText(t.raw("pageNumbers")),
      },
    };
    void downloadReceipt({
      receipt: doc,
      fileName: t("fileName", { code }),
      producer: site.name,
    }).finally(() => setWriting(false));
  };

  return (
    <div className="flex flex-wrap gap-2" data-testid="receipt-actions">
      <Button
        type="button"
        variant="outlinedOnCard"
        size="sm"
        onClick={download}
        aria-busy={writing}
        data-testid="download-receipt"
      >
        {writing ? (
          <LoaderIcon className="animate-spin" aria-hidden="true" />
        ) : (
          <DownloadIcon aria-hidden="true" />
        )}
        {t("download")}
      </Button>
      {dois.length === 0 ? null : (
        <Button
          type="button"
          variant="outlinedOnCard"
          size="sm"
          onClick={copyDois}
          data-testid="copy-dois"
        >
          {copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
          {copied ? t("copied") : t("copyDois", { count: dois.length })}
        </Button>
      )}
    </div>
  );
}
