"use client";

import * as React from "react";
import {
  BanIcon,
  CheckCheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  PencilIcon,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Collapse } from "@/components/motion/collapse";
import { Button } from "@/components/ui/button";
import { checkOf } from "@/features/checks";
import { WrongResultButton } from "@/features/feedback/wrong-result";
import { cn } from "@/lib/cn";
import { placeKey, useIssuePlaces } from "@/lib/anchor";
import { placesOf } from "@/lib/docs";
import {
  isResolved,
  type CheckedReference,
  type Issue,
  type ModuleId,
  type Place,
} from "@/lib/domain";
import { useWording } from "@/lib/i18n";
import { fixedKey, useJobStore, useUiStore } from "@/stores";

import { IssueDetails } from "./details";
import { verdictOfCode } from "./findings-view";
import { ReferenceNote, ReferenceSources, VerdictExplanation } from "./reference-row";
import { usePlainDetail } from "./source-name";
import { TONE } from "./severity-dots";

/** The entry a finding names by its key, before or without a place in the text. */
function namedKey(issue: Issue): string | undefined {
  for (const anchor of issue.anchors) {
    if (anchor.kind === "bibkey") return anchor.bibkey;
  }
  return undefined;
}

/** The key or the label the module itself named the finding by. */
function namedParam(issue: Issue): string | undefined {
  const key = issue.params?.["key"];
  // A key that begins with an underscore is the module's own placeholder.
  return typeof key === "string" && key !== "" && !key.startsWith("_") ? key : undefined;
}

/** The words a finding quotes, for a reference in a list that has no keys. */
function namedQuote(issue: Issue): string | undefined {
  for (const anchor of issue.anchors) {
    if ((anchor.kind === "range" || anchor.kind === "quote") && anchor.quote !== "") {
      return anchor.quote;
    }
  }
  return undefined;
}

/**
 * One finding inside a check card: the row that names it, the place it points
 * at said in words, and the panel that opens under it with the facts, the
 * actions and the marks.
 *
 * It is drawn again only when something of its own changes - its finding, its
 * places, its marks, whether it is open. A card of a dissertation adds its rows
 * a slice at a time, and a row that redrew whenever the list around it grew
 * would make every slice cost as much as the whole list drawn so far.
 */
export const IssueRow = React.memo(function IssueRow({
  docId,
  module,
  issue,
  reference,
  requestId,
}: {
  readonly docId: string;
  readonly module: ModuleId;
  readonly issue: Issue;
  /** The checked entry this finding is about, whose result is read here. */
  readonly reference?: CheckedReference;
  /** The request that brought the result, for a report that the finding is wrong. */
  readonly requestId?: string;
}) {
  const t = useTranslations("results");
  const format = useFormatter();
  const phrase = useWording();
  const key = fixedKey(docId, module, issue.issueId);
  const open = useUiStore((state) => state.openIssues[key] === true);
  const toggleIssue = useUiStore((state) => state.toggleIssue);
  const marked = useJobStore((state) => state.fixed[key] === true);
  const ignored = useJobStore((state) => state.ignored[key] === true);
  const severityLabel =
    issue.severity === "critical"
      ? t("severityName.critical")
      : issue.severity === "warning"
        ? t("severityName.warning")
        : t("severityName.info");

  /*
   * Where this finding ended up on the live text, and what that is worth
   * saying: the page it falls on, the entry of a bibliography it names, the
   * sentence the module quoted, and whether it could be placed at all. The
   * resolver works it out in a worker when the answer arrives and again when
   * the text settles after being edited; here it is only read.
   */
  const resolved = useIssuePlaces(docId, module, issue.issueId);
  const places = React.useMemo(() => placesOf(resolved), [resolved]);
  /*
   * The panel is built the first time the row opens, and kept from then on so
   * that closing it folds it away rather than dropping it out from under the
   * fold. A closed panel is inert: nothing in it can be pressed or reached, and
   * the browser's own search does not look inside it, so nobody can tell that it
   * is not there yet. It is most of a row, and a card of a dissertation is
   * fifteen hundred rows that are almost all closed.
   */
  const [built, setBuilt] = React.useState(open);
  if (open && !built) setBuilt(true);

  /*
   * A finding that is the result of looking a reference up is read by its
   * reference: which one of the forty it is comes before anything else about
   * it. So the reference stands in the row itself, under the sentence - its
   * key in a .bib, its own words in a list - at every width, where the key at
   * the end of the row was dropped on a phone.
   */
  const verdict = verdictOfCode(issue.code);
  const aboutReferences = checkOf(module)?.countsReferences === true;
  const entryKey = aboutReferences ? (places.bibkeys[0] ?? namedKey(issue)) : undefined;
  const entryLabel = !aboutReferences
    ? undefined
    : (entryKey ??
      (verdict === undefined ? undefined : (places.quote ?? namedQuote(issue))) ??
      namedParam(issue));

  /*
   * The row stands on the ground of its severity, so a list of twenty reads as
   * red and amber at a glance; the dot at its start says the same thing, and
   * the opened panel says it in a word, so the colour is never the only thing
   * carrying it. The word is in the button's name as well, for whoever is not
   * looking at the colour at all.
   */
  return (
    <li className="finding-row" data-severity={issue.severity}>
      <button
        type="button"
        aria-expanded={open}
        className="finding-row-button"
        onClick={() => toggleIssue(key)}
      >
        <span
          className={cn("size-2.5 shrink-0 rounded-full", TONE[issue.severity])}
          aria-hidden="true"
        />
        <span className="sr-only">{severityLabel}: </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block font-medium",
              (marked || ignored) && "line-through opacity-70",
            )}
          >
            {phrase(issue.titleKey, issue.params, issue.code)}
          </span>
          {entryLabel === undefined ? null : (
            <span
              className={cn(
                "mt-0.5 block truncate text-xs text-muted-foreground",
                entryKey === undefined ? "font-serif" : "font-mono",
              )}
              data-testid="issue-entry"
            >
              {entryLabel}
            </span>
          )}
        </span>

        {/* Where it is, in the words available before anything is highlighted:
            the page it falls on, the entry of the bibliography it names, and
            how many places there are when there is more than one. This is what
            a person takes to their own editor. */}
        {places.pages.length > 0 ? (
          <span
            className="shrink-0 font-mono text-xs text-muted-foreground"
            data-testid="issue-pages"
          >
            {t("place.pages", {
              pages: places.pages.map((page) => format.number(page)).join(", "),
              count: places.pages.length,
            })}
          </span>
        ) : null}
        {places.pages.length === 0 &&
        places.bibkeys.length > 0 &&
        entryKey === undefined ? (
          <span
            className="hidden max-w-40 shrink-0 truncate font-mono text-xs text-muted-foreground sm:inline"
            data-testid="issue-bibkey"
          >
            {places.bibkeys[0]}
          </span>
        ) : null}
        {places.count > 1 ? (
          <span
            className="shrink-0 font-mono text-xs text-muted-foreground"
            data-testid="issue-occurrences"
          >
            {t("place.occurrences", { count: places.count })}
          </span>
        ) : null}

        {/* What became of the address, in words. A finding whose place could
            not be worked out keeps its card and says so, because the
            alternative - a page number beside it that came from somewhere else -
            reads exactly like a page number that is right. */}
        {places.edited ? (
          <span className="shrink-0 text-xs text-warning" data-testid="issue-edited">
            {t("place.edited")}
          </span>
        ) : places.lost > 0 && places.resolved === 0 ? (
          <span className="shrink-0 text-xs text-warning" data-testid="issue-lost">
            {t("place.lost")}
          </span>
        ) : null}
      </button>

      <Collapse open={open}>
        {built ? (
          <IssuePanel
            docId={docId}
            module={module}
            issue={issue}
            severityLabel={severityLabel}
            resolved={resolved}
            quote={places.quote}
            marked={marked}
            ignored={ignored}
            {...(reference === undefined ? {} : { reference })}
            {...(requestId === undefined ? {} : { requestId })}
          />
        ) : null}
      </Collapse>
    </li>
  );
});

/**
 * What opens under a finding: its facts, the sentence it is about, the actions
 * and the marks. It is a component of its own so that everything it reads and
 * works out begins with the first opening, and a closed row carries none of it.
 */
function IssuePanel({
  docId,
  module,
  issue,
  reference,
  requestId,
  severityLabel,
  resolved,
  quote,
  marked,
  ignored,
}: {
  readonly docId: string;
  readonly module: ModuleId;
  readonly issue: Issue;
  readonly reference?: CheckedReference;
  readonly requestId?: string;
  readonly severityLabel: string;
  readonly resolved: readonly Place[];
  readonly quote: string | undefined;
  readonly marked: boolean;
  readonly ignored: boolean;
}) {
  const t = useTranslations("results");
  const phrase = useWording();
  const plain = usePlainDetail();
  const openOverlay = useUiStore((state) => state.openOverlay);
  const toggleFixed = useJobStore((state) => state.toggleFixed);
  const toggleIgnored = useJobStore((state) => state.toggleIgnored);
  /**
   * The place the editor opens at: the one a proposed replacement is for, since
   * that is where it can be put in, and otherwise the first that can be reached.
   */
  const replacement = issue.actions.find((action) => action.kind === "replace");
  const reachable = (place: (typeof resolved)[number] | undefined) =>
    place !== undefined && isResolved(place) && place.range !== undefined;
  const offered =
    replacement === undefined ? undefined : resolved[replacement.anchorIndex];
  const target = reachable(offered) ? offered : resolved.find(reachable);

  return (
    <div className="px-2 pb-2">
      <div
        className={cn(
          "space-y-2 rounded-xl border border-s-[3px] bg-card p-3 text-sm",
          issue.severity === "critical" && "border-critical-border border-s-critical",
          issue.severity === "warning" && "border-warning-border border-s-warning",
          issue.severity === "info" && "border-s-muted-foreground",
        )}
      >
        <span
          className={cn(
            "inline-block rounded-sm border px-1.5 py-0.5 text-2xs font-semibold tracking-wide uppercase",
            issue.severity === "critical" &&
              "border-critical-border bg-critical-soft text-critical",
            issue.severity === "warning" &&
              "border-warning-border bg-warning-soft text-warning",
            issue.severity === "info" && "border-border bg-muted text-muted-foreground",
          )}
          aria-hidden="true"
        >
          {severityLabel}
        </span>
        {/* The result of the entry this finding is about: where it was
                checked and what each source answered. */}
        <VerdictExplanation verdict={verdictOfCode(issue.code)} />
        {reference === undefined ? null : (
          <>
            <ReferenceNote reference={reference} />
            <ReferenceSources reference={reference} />
          </>
        )}
        {/* Plain text from the module, placed as a text node and never as
                markup. */}
        {issue.detail === undefined ? null : <p>{plain(issue.detail)}</p>}

        {/* The sentence the module was looking at. It is the third way of
                naming a place, and the one that works in a document with no
                pages and no bibliography keys. */}
        {quote === undefined ? null : (
          <p
            /* A sentence out of the manuscript, so it is set in the serif:
                   the face follows what the text is and not the panel it is
                   standing in. It is the same quote the card in the editor
                   shows, and it is set the same way there. */
            className="border-s-2 ps-2.5 font-serif text-sm break-words text-muted-foreground"
            data-testid="issue-quote"
          >
            {quote}
          </p>
        )}

        <IssueDetails module={module} issue={issue} />

        <div className="flex flex-wrap gap-2">
          {issue.actions.map((action, index) => {
            if (action.kind === "copy") {
              return (
                <Button
                  key={index}
                  type="button"
                  size="xs"
                  variant="outlinedOnCard"
                  onClick={() => void navigator.clipboard.writeText(action.value)}
                >
                  <CopyIcon aria-hidden="true" />
                  {phrase(action.labelKey ?? "", undefined, t("copy"))}
                </Button>
              );
            }
            if (action.kind === "openSource") {
              return (
                <Button
                  key={index}
                  type="button"
                  size="xs"
                  variant="outlinedOnCard"
                  asChild
                >
                  <a href={action.url} target="_blank" rel="noopener noreferrer">
                    <ExternalLinkIcon aria-hidden="true" />
                    {phrase(action.labelKey ?? "", undefined, t("openSource"))}
                  </a>
                </Button>
              );
            }
            /*
             * A replacement the module proposes is not applied from here.
             * Applying one changes the manuscript, and a change to the
             * manuscript is made where the manuscript is - in the editor,
             * inside the undo history, with the person looking at the
             * sentence it lands in. The button that takes them there is
             * below, and it is the same one that takes them to the place.
             * It travels in the report as well, beside the finding, for
             * somebody working in their own editor.
             */
            // An action of a kind this version does not define is simply
            // not offered; the rest of the card is shown.
            return null;
          })}

          {/* One step to the place in the text, and one step back: the
                  overlay opens scrolled to the fragment with this finding
                  selected beside it, and closing it returns here with the card
                  still open. Offered only where there is somewhere to go. */}
          {target === undefined ? null : (
            <Button
              type="button"
              size="xs"
              variant="outlinedOnCard"
              data-testid="show-in-text"
              onClick={() =>
                openOverlay({
                  docId: target.docId,
                  focus: placeKey(docId, module, issue.issueId, resolved.indexOf(target)),
                })
              }
            >
              <PencilIcon aria-hidden="true" />
              {t("showInText")}
            </Button>
          )}

          {/* Two marks, and they mean different things: "I have dealt with
                  this" and "the check is right and I do not want it". Each is a
                  toggle, pressing one clears the other, and neither touches the
                  text or travels to the server. */}
          <Button
            type="button"
            size="xs"
            variant={marked ? "tonal" : "outlined"}
            aria-pressed={marked}
            onClick={() => toggleFixed(docId, module, issue.issueId)}
          >
            <CheckCheckIcon aria-hidden="true" />
            {t("fixed")}
          </Button>
          <Button
            type="button"
            size="xs"
            variant={ignored ? "tonal" : "outlined"}
            aria-pressed={ignored}
            data-testid="ignore-issue"
            onClick={() => toggleIgnored(docId, module, issue.issueId)}
          >
            <BanIcon aria-hidden="true" />
            {t("ignore")}
          </Button>

          {/* The third answer to a finding: not "dealt with", not "right
                    but unwanted", but "the check is mistaken" - and that one
                    goes to us rather than staying in this browser. */}
          <WrongResultButton
            module={module}
            code={issue.code}
            issueId={issue.issueId}
            {...(reference === undefined ? {} : { reference })}
            variant="outlinedOnCard"
            {...(requestId === undefined ? {} : { requestId })}
          />
        </div>
      </div>
    </div>
  );
}
