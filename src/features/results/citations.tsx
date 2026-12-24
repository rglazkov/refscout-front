"use client";

import * as React from "react";
import { ExternalLinkIcon, PencilIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { docSpanOf } from "@/lib/anchor";
import { docRegistry } from "@/lib/docs";
import { type Anchor, type CitationEvidence, type UnreadReference } from "@/lib/domain";
import { useUiStore } from "@/stores";

import { safeUrl } from "./references";

/** The citations of a body by the key they cite, so an entry's row finds its own. */
export const CitationsContext = React.createContext<
  ReadonlyMap<string, readonly CitationEvidence[]>
>(new Map());

export function citationsByKey(
  citations: readonly CitationEvidence[],
): ReadonlyMap<string, readonly CitationEvidence[]> {
  const map = new Map<string, CitationEvidence[]>();
  for (const citation of citations) {
    const members = map.get(citation.key);
    if (members === undefined) map.set(citation.key, [citation]);
    else members.push(citation);
  }
  return map;
}

/**
 * A place the module pointed at, as text and as a span of the person's copy.
 * The text is the person's own where the anchor still lands on it, and the
 * module's quotation otherwise; the span exists only in the first case.
 */
function placeOf(
  docId: string,
  anchor: Anchor,
): {
  readonly text?: string;
  readonly range?: { readonly docId: string; readonly from: number; readonly to: number };
} {
  const quote =
    anchor.kind === "range" || anchor.kind === "quote" ? anchor.quote : undefined;
  if (anchor.kind !== "range") return quote === undefined ? {} : { text: quote };
  const owner = anchor.docId ?? docId;
  const source = docRegistry.get(owner)?.text;
  if (source === undefined) return { text: anchor.quote };
  const span = docSpanOf(source, anchor.from, anchor.to);
  const from = span.from as unknown as number;
  const to = span.to as unknown as number;
  const text = source.slice(from, to);
  // A copy edited since the check no longer holds the quoted words there.
  if (text !== anchor.quote) return { text: anchor.quote };
  return { text, range: { docId: owner, from, to } };
}

/**
 * Where the manuscript cites an entry, each citing sentence beside the closest
 * sentences of the cited work's abstract. There is no verdict and no score:
 * the person reads the two and draws the conclusion.
 */
export function EntryCitations({
  docId,
  bibkey,
}: {
  readonly docId: string;
  readonly bibkey: string | undefined;
}) {
  const all = React.useContext(CitationsContext);
  const citations = bibkey === undefined ? undefined : all.get(bibkey);
  const t = useTranslations("results.citations");
  if (citations === undefined || citations.length === 0) return null;
  return (
    <section className="space-y-2" data-testid="entry-citations">
      <h4 className="text-xs font-semibold text-muted-foreground">{t("title")}</h4>
      <ul className="space-y-2">
        {citations.map((citation, index) => (
          <Citation key={index} docId={docId} citation={citation} />
        ))}
      </ul>
    </section>
  );
}

function Citation({
  docId,
  citation,
}: {
  readonly docId: string;
  readonly citation: CitationEvidence;
}) {
  const t = useTranslations("results.citations");
  const openOverlay = useUiStore((state) => state.openOverlay);
  const place = placeOf(docId, citation.anchor);
  const source = safeUrl(citation.sourceUrl);

  return (
    <li
      className="grid gap-2 rounded-lg border bg-background p-2.5 sm:grid-cols-2"
      data-testid="citation"
      data-status={citation.status}
    >
      <div className="space-y-1">
        <p className="text-2xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t("yourSentence")}
        </p>
        <p className="font-serif text-sm break-words">{place.text ?? "—"}</p>
        {place.range === undefined ? null : (
          <Button
            type="button"
            size="xs"
            variant="outlinedOnCard"
            onClick={() =>
              place.range === undefined
                ? undefined
                : openOverlay({ docId: place.range.docId, at: place.range })
            }
          >
            <PencilIcon aria-hidden="true" />
            {t("showInText")}
          </Button>
        )}
      </div>
      <div className="space-y-1">
        <p className="text-2xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t("abstract")}
        </p>
        {citation.status === "evidence" ? (
          <ol className="space-y-1">
            {citation.closest.map((sentence, index) => (
              <li key={index} className="font-serif text-sm break-words">
                {sentence.sentence}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">
            {citation.status === "no_overlap"
              ? t("status.noOverlap")
              : citation.status === "no_abstract"
                ? t("status.noAbstract")
                : citation.status === "no_doi"
                  ? t("status.noDoi")
                  : citation.status === "not_in_bib"
                    ? t("status.notInBib")
                    : citation.status === "lookup_failed"
                      ? t("status.lookupFailed")
                      : null}
          </p>
        )}
        {source === null ? null : (
          <a
            href={source}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs underline underline-offset-2"
          >
            {t("openSource")}
            <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
          </a>
        )}
      </div>
    </li>
  );
}

/**
 * The entries the check could not read, apart from the rest: the person sees
 * which entries the check did not cover, each by its text where the module
 * pointed at it and by its number otherwise.
 */
export function UnreadEntries({
  docId,
  entries,
}: {
  readonly docId: string;
  readonly entries: readonly UnreadReference[];
}) {
  const t = useTranslations("results.unread");
  const format = useFormatter();
  if (entries.length === 0) return null;
  return (
    <section
      className="space-y-1.5 rounded-lg bg-muted px-3.5 py-2.5 text-sm"
      data-testid="unread-entries"
    >
      <p className="font-medium">
        {t.rich("title", {
          count: entries.length,
          n: (chunks) => <span className="font-mono tabular-nums">{chunks}</span>,
        })}
      </p>
      <ul className="space-y-1">
        {entries.map((entry) => {
          const text =
            entry.anchor === undefined ? undefined : placeOf(docId, entry.anchor).text;
          return (
            <li key={entry.position} className="flex gap-2">
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {format.number(entry.position)}
              </span>
              <span className="min-w-0 font-serif break-words">
                {text ?? t("entry", { number: format.number(entry.position) })}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
