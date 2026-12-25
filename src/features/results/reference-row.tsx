"use client";

import * as React from "react";
import { ExternalLinkIcon, PencilIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Collapse } from "@/components/motion/collapse";
import { Button } from "@/components/ui/button";
import { WrongResultButton } from "@/features/feedback/wrong-result";
import { cn } from "@/lib/cn";
import { useReferencePlaces } from "@/lib/anchor";
import { type CheckedReference, type ModuleId, isKnownStatus } from "@/lib/domain";
import { useUiStore } from "@/stores";

import { NOTED, referenceTone, shownVerdict, type ReferenceTone } from "./findings-view";
import { ReferenceCheckAgain } from "./check-again";
import { EntryCitations } from "./citations";
import {
  entryOf,
  recordLinkOf,
  safeUrl,
  similarRecordOf,
  type Entry,
} from "./references";
import { useSourceName } from "./source-name";

/** The dot of a tone, the way a finding's dot shows its severity. */
const DOT: Readonly<Record<ReferenceTone, string>> = {
  ok: "bg-ok",
  critical: "bg-critical",
  warning: "bg-warning",
  info: "bg-muted-foreground",
};

/** The panel under an opened row, edged in the colour of its tone. */
const PANEL: Readonly<Record<ReferenceTone, string>> = {
  ok: "border-ok-border border-s-ok",
  critical: "border-critical-border border-s-critical",
  warning: "border-warning-border border-s-warning",
  info: "border-s-muted-foreground",
};

/**
 * The verdict of an entry in a word. A mismatch the module expected is named by
 * the short name of its note, and the note itself is read under it; a verdict
 * this release does not define is named by nothing at all rather than by a guess.
 */
export function useVerdictWord(): (row: {
  readonly verdict: string;
  readonly note?: CheckedReference["note"];
}) => string | null {
  const t = useTranslations("results.reference.verdict");
  const root = useTranslations();
  return React.useCallback(
    (row) => {
      if (row.verdict === "mismatch" && row.note !== undefined) {
        const short = `noteType.${row.note.key}`;
        // A note this release has no name for is still a difference, and that
        // much can be said of it.
        return root.has(short) ? root(short) : t("mismatch");
      }
      switch (row.verdict) {
        case "verified":
          return t("verified");
        case "mismatch":
          return t("mismatch");
        case "partial":
          return t("partial");
        case "retracted":
          return t("retracted");
        case "not-found":
          return t("notFound");
        case "unchecked":
          return t("unchecked");
        case "unverifiable":
          return t("unverifiable");
        default:
          return null;
      }
    },
    [t, root],
  );
}

/** What the note of an entry says, whole, or nothing when it has none. */
export function useNoteText(): (note: CheckedReference["note"]) => string | null {
  const root = useTranslations();
  return React.useCallback(
    (note) =>
      note !== undefined && root.has(note.key) ? root(note.key, note.params) : null,
    [root],
  );
}

/** The note of an entry in a sentence, right under the word that names it. */
export function ReferenceNote({ reference }: { readonly reference: CheckedReference }) {
  const note = useNoteText()(reference.note);
  return note === null ? null : (
    <p className="text-sm leading-[1.45]" data-testid="reference-note">
      {note}
    </p>
  );
}

/**
 * What an outcome does and does not say, for the two that are read as more
 * than they are. "No match found" is not a statement that a paper does not
 * exist, and "not checked" is not a statement about the reference at all - a
 * person deciding what to do about their bibliography has to be told both.
 */
export function VerdictExplanation({
  verdict,
}: {
  readonly verdict: string | undefined;
}) {
  const t = useTranslations("results.reference.explain");
  if (verdict !== "not-found" && verdict !== "unchecked") return null;
  return (
    <p
      className="text-sm leading-[1.45]"
      data-testid="verdict-explanation"
      data-verdict={verdict}
    >
      {verdict === "not-found" ? t("notFound") : t("unchecked")}
    </p>
  );
}

/**
 * Where an entry was checked: the record it was found in, the free copy when
 * there is one, every source asked with what it answered, and - for an entry a
 * source left open - what is missing and the button that asks again. It stands
 * in the opened row of the entry and in the opened row of a finding about the
 * entry, so the result of every entry is readable wherever the entry is.
 */
export function ReferenceSources({
  reference,
}: {
  readonly reference: CheckedReference;
}) {
  const t = useTranslations("results.reference");
  const sourceName = useSourceName();
  const similar = similarRecordOf(reference);
  const record = similar === null ? recordLinkOf(reference) : null;
  const openCopy = safeUrl(reference.openCopyUrl);

  return (
    <div className="space-y-1.5" data-testid="reference-sources">
      {similar === null ? null : (
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
          <a
            href={similar.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-sm underline underline-offset-2"
            data-testid="reference-similar"
          >
            {t("similarRecord")}
            <ExternalLinkIcon className="size-3.5 shrink-0" aria-hidden="true" />
          </a>
          <span aria-hidden="true">·</span>
          <span>{sourceName(similar.source)}</span>
        </p>
      )}
      {record === null ? null : (
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
          <span>{t("checkedIn", { source: sourceName(record.source) })}</span>
          <span aria-hidden="true">·</span>
          <a
            href={record.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-sm font-mono break-all underline underline-offset-2"
            data-testid="reference-record"
          >
            {record.url.replace(/^https?:\/\//, "")}
            <ExternalLinkIcon className="size-3.5 shrink-0" aria-hidden="true" />
          </a>
          {openCopy === null ? null : (
            <>
              <span aria-hidden="true">·</span>
              <a
                href={openCopy}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-sm underline underline-offset-2"
                data-testid="reference-open-copy"
              >
                {t("openCopy")}
                <ExternalLinkIcon className="size-3.5 shrink-0" aria-hidden="true" />
              </a>
            </>
          )}
        </p>
      )}
      <ul className="flex flex-wrap gap-1.5 text-xs" aria-label={t("sourcesAsked")}>
        {reference.sources.map((source, index) => {
          const url = source.status === "found" ? safeUrl(source.url) : null;
          const name = sourceName(source.source);
          return (
            <li
              key={`${source.source}:${index}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-background px-2.5 py-0.5"
              data-testid="reference-source"
              data-status={source.status}
            >
              {url === null ? (
                <span className="font-semibold">{name}</span>
              ) : (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline underline-offset-2"
                >
                  {name}
                </a>
              )}
              {isKnownStatus(source.status) ? (
                <span
                  className={cn(
                    source.status === "found" && "text-ok",
                    source.status === "not-found" && "text-warning",
                    source.status === "failed" && "text-muted-foreground",
                  )}
                >
                  {source.status === "found"
                    ? t("status.found")
                    : source.status === "not-found"
                      ? t("status.notFound")
                      : t("status.failed")}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      <ReferenceCheckAgain reference={reference} />
    </div>
  );
}

/** The entry an anchor points at, as the person's own copy has it, kept up to date. */
export function useEntry(
  docId: string,
  module: ModuleId,
  reference: CheckedReference,
): Entry {
  const places = useReferencePlaces(docId, module, reference.referenceId);
  return React.useMemo(
    () => entryOf(places, reference.anchor),
    [places, reference.anchor],
  );
}

/**
 * One checked entry of a bibliography, as a row of the list in its check's
 * card: the dot of its verdict, the key it is cited by - or, with no key, its
 * text - and the database it was found in. Opened, it says what was established
 * and where, and offers the two things that can be done about it: go to the
 * entry, or say the check got it wrong.
 */
export const ReferenceRow = React.memo(function ReferenceRow({
  docId,
  module,
  reference,
  requestId,
}: {
  readonly docId: string;
  readonly module: ModuleId;
  readonly reference: CheckedReference;
  readonly requestId?: string;
}) {
  const t = useTranslations("results.reference");
  const verdictWord = useVerdictWord();
  const sourceName = useSourceName();
  const key = `${docId}:${module}:reference:${reference.referenceId}`;
  const open = useUiStore((state) => state.openIssues[key] === true);
  const toggleIssue = useUiStore((state) => state.toggleIssue);
  const openOverlay = useUiStore((state) => state.openOverlay);
  const entry = useEntry(docId, module, reference);
  // An entry with no place in the text is named by what the module read of it.
  const name = entry.key ?? (entry.text === undefined ? reference.key : undefined);
  const tone = referenceTone(shownVerdict(reference));
  const word = verdictWord(reference);
  const found = reference.sources.find((source) => source.status === "found");

  // The panel is built the first time the row opens, as a finding's is: most
  // rows of a dissertation's bibliography are never opened.
  const [built, setBuilt] = React.useState(open);
  if (open && !built) setBuilt(true);

  return (
    <li
      className="finding-row"
      data-severity={tone}
      data-testid="reference-row"
      data-verdict={reference.verdict}
    >
      <button
        type="button"
        aria-expanded={open}
        className="finding-row-button"
        onClick={() => toggleIssue(key)}
      >
        <span
          className={cn("size-2.5 shrink-0 rounded-full", DOT[tone])}
          aria-hidden="true"
        />
        {/* The outcome in a word and the reference under it, as a finding's row
            has its sentence and its reference: the dot is never the only thing
            that says how the entry came out. */}
        <span className="min-w-0 flex-1">
          {word === null ? null : <span className="block font-medium">{word}</span>}
          {name === undefined ? (
            <span
              className={cn(
                "block truncate font-serif",
                word !== null && "mt-0.5 text-xs text-muted-foreground",
              )}
            >
              {entry.text ?? reference.title ?? t("noText")}
            </span>
          ) : (
            <span
              className={cn(
                "block truncate font-mono",
                word === null
                  ? "text-sm font-semibold"
                  : "mt-0.5 text-xs text-muted-foreground",
              )}
            >
              {name}
            </span>
          )}
        </span>
        {found === undefined ? null : (
          <span className="hidden shrink-0 font-mono text-xs text-muted-foreground sm:inline">
            {sourceName(found.source)}
          </span>
        )}
      </button>

      <Collapse open={open}>
        {built ? (
          <div className="px-2 pb-2">
            <div
              className={cn(
                "space-y-2 rounded-xl border border-s-[3px] bg-card p-3 text-sm",
                PANEL[tone],
              )}
            >
              <ReferenceNote reference={reference} />
              <VerdictExplanation verdict={reference.verdict} />
              {/* The entry as the person's bibliography has it, character for
                character: it is their text, so it is set in the serif. */}
              {entry.text === undefined ? null : (
                <p
                  className="border-s-2 ps-2.5 font-serif text-sm break-words whitespace-pre-wrap text-muted-foreground"
                  data-testid="reference-entry"
                >
                  {entry.text}
                </p>
              )}
              {reference.doi === undefined ? null : (
                <p className="font-mono text-xs break-all">{`doi:${reference.doi}`}</p>
              )}
              <ReferenceSources reference={reference} />
              <EntryCitations docId={docId} bibkey={entry.key ?? reference.key} />

              <div className="flex flex-wrap gap-2">
                {entry.range === undefined ? null : (
                  <Button
                    type="button"
                    size="xs"
                    variant="outlinedOnCard"
                    data-testid="reference-show-in-text"
                    onClick={() =>
                      entry.range === undefined
                        ? undefined
                        : openOverlay({ docId: entry.range.docId, at: entry.range })
                    }
                  >
                    <PencilIcon aria-hidden="true" />
                    {t("showInText")}
                  </Button>
                )}
                <WrongResultButton
                  module={module}
                  code={reference.verdict}
                  issueId={reference.referenceId}
                  reference={reference}
                  variant="outlinedOnCard"
                  {...(requestId === undefined ? {} : { requestId })}
                />
              </div>
            </div>
          </div>
        ) : null}
      </Collapse>
    </li>
  );
});

/** How many keys of a group are named under its sentence, as with findings. */
const KEYS_SHOWN = 3;

/**
 * Two or more entries of one verdict, as one row: the number and the sentence
 * in the plural, the first few keys, and the button that opens the group into
 * its entries in place.
 */
export function ReferenceGroup({
  docId,
  module,
  verdict,
  references,
  onShowAll,
}: {
  readonly docId: string;
  readonly module: ModuleId;
  readonly verdict: string;
  readonly references: readonly CheckedReference[];
  readonly onShowAll: () => void;
}) {
  const t = useTranslations("results");
  const group = useTranslations("results.reference.group");
  const format = useFormatter();
  const tone = referenceTone(verdict);
  const count = references.length;
  const number = (chunks: React.ReactNode) => (
    <span className="font-mono tabular-nums">{chunks}</span>
  );
  const values = { count, n: number };
  const sentence = (() => {
    switch (verdict) {
      case "verified":
        return group.rich("verified", values);
      case "mismatch":
        return group.rich("mismatch", values);
      case "partial":
        return group.rich("partial", values);
      case "retracted":
        return group.rich("retracted", values);
      case "not-found":
        return group.rich("notFound", values);
      case "unchecked":
        return group.rich("unchecked", values);
      case "unverifiable":
        return group.rich("unverifiable", values);
      case NOTED:
        return group.rich("noted", values);
      default:
        return group.rich("other", values);
    }
  })();

  return (
    <li
      className="finding-row"
      data-severity={tone}
      data-testid="reference-group"
      data-verdict={verdict}
    >
      <div className="flex items-center gap-2.5 px-3.5 pt-2.5 text-sm">
        <span
          className={cn("size-2.5 shrink-0 rounded-full", DOT[tone])}
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1 font-medium">{sentence}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 px-3.5 ps-[2.125rem] pt-2 pb-2.5">
        {references.slice(0, KEYS_SHOWN).map((reference) => (
          <GroupKey
            key={reference.referenceId}
            docId={docId}
            module={module}
            reference={reference}
          />
        ))}
        <Button
          type="button"
          size="xs"
          variant="tonal"
          data-testid="show-all"
          onClick={onShowAll}
        >
          {t.rich("showAll", { count: format.number(count), n: number })}
        </Button>
      </div>
    </li>
  );
}

function GroupKey({
  docId,
  module,
  reference,
}: {
  readonly docId: string;
  readonly module: ModuleId;
  readonly reference: CheckedReference;
}) {
  const entry = useEntry(docId, module, reference);
  const label = entry.key ?? entry.text ?? reference.key ?? reference.title;
  if (label === undefined) return null;
  return (
    <span className="finding-key" data-testid="finding-key">
      {label}
    </span>
  );
}
