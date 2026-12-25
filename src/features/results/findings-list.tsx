"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/cn";
import { useIssuePlaces } from "@/lib/anchor";
import { placesOf } from "@/lib/docs";
import {
  type CheckedReference,
  type CitationEvidence,
  type Issue,
  type ModuleId,
  type UnreadReference,
} from "@/lib/domain";
import { useWording } from "@/lib/i18n";
import {
  cardKey,
  groupKey,
  NO_FILTER,
  useUiStore,
  type FindingFilter,
  type LevelFilter,
} from "@/stores";

import {
  bySeriousness,
  filterChoices,
  findingLines,
  referenceLines,
  referenceRows,
  strongest,
  visibleFindings,
  visibleReferences,
  type FilterChoices,
  type FindingLine,
  type FindingType,
} from "./findings-view";
import { CitationsContext, citationsByKey, UnreadEntries } from "./citations";
import { IssueRow } from "./issue-row";
import { ReferenceGroup, ReferenceRow } from "./reference-row";
import { referenceOfIssue } from "./references";
import { TONE } from "./severity-dots";

/**
 * The findings of one opened check card: the filters over them, and the list.
 *
 * Findings of one code stand as one row from two of them on, with the number
 * and a sentence in the plural, the first few places, and a button that opens
 * the group into its findings. The filters change what the list draws. Neither
 * changes what was found: every finding is a row once its group is opened, the
 * counters on the cards count all of them, and the editor and the report keep
 * one line per finding whatever is chosen here.
 */
export function FindingsList({
  docId,
  module,
  issues,
  references = NO_REFERENCES,
  citations = NO_CITATIONS,
  unread = NO_UNREAD,
  morphing,
  requestId,
}: {
  readonly docId: string;
  readonly module: ModuleId;
  readonly issues: readonly Issue[];
  /**
   * BibCheck: every entry it checked. The verified ones stand as rows of their
   * own after the findings, and so does an entry of another verdict that no
   * finding is about; the rest show their result in the row of their finding.
   */
  readonly references?: readonly CheckedReference[];
  /** BibCheck: each citing sentence beside the closest sentences of the cited abstract. */
  readonly citations?: readonly CitationEvidence[];
  /** BibCheck: the entries it could not read, shown apart after the list. */
  readonly unread?: readonly UnreadReference[];
  /** The request that brought the result, for a report that a finding is wrong. */
  readonly requestId?: string;
  /** The card is travelling to its open shape; every drawn row is laid out now. */
  readonly morphing: boolean;
}) {
  const t = useTranslations("results");
  const card = cardKey(docId, module);
  const filter = useUiStore((state) => state.findingFilters[card]) ?? NO_FILTER;
  const openGroups = useUiStore((state) => state.openGroups);
  const openGroup = useUiStore((state) => state.openGroup);
  const list = React.useRef<HTMLUListElement | null>(null);
  const focusAt = React.useRef<number | null>(null);

  const rows = React.useMemo(
    () => referenceRows(references, issues),
    [references, issues],
  );
  const aboutIssue = React.useMemo(() => referenceOfIssue(references), [references]);
  const byKey = React.useMemo(() => citationsByKey(citations), [citations]);
  const choices = React.useMemo(
    () => filterChoices(bySeriousness(issues), rows),
    [issues, rows],
  );
  // The most serious first, whatever order the module wrote them down in.
  const visible = React.useMemo(
    () => bySeriousness(visibleFindings(issues, filter)),
    [issues, filter],
  );
  const shownRows = React.useMemo(
    () => visibleReferences(rows, issues, filter),
    [rows, issues, filter],
  );
  const lines = React.useMemo<readonly FindingLine[]>(
    () => [
      ...findingLines(visible, (code) => openGroups[groupKey(card, code)] === true),
      ...referenceLines(
        shownRows,
        (verdict) => openGroups[groupKey(card, `reference:${verdict}`)] === true,
      ),
    ],
    [visible, shownRows, openGroups, card],
  );
  const drawn = useRowsDrawn(lines.length);

  // A group opened from the keyboard hands the focus to its first finding: the
  // button that was pressed has gone, and the rows it became are where it was.
  React.useEffect(() => {
    const at = focusAt.current;
    if (at === null || at >= drawn) return;
    list.current?.children[at]?.querySelector<HTMLElement>("button")?.focus();
    focusAt.current = null;
  }, [lines, drawn]);

  return (
    <CitationsContext.Provider value={byKey}>
      <div className="flex flex-col gap-3 border-t pt-3">
        <FindingFilters card={card} choices={choices} filter={filter} />

        {lines.length === 0 ? (
          <p
            className="rounded-[1.125rem] bg-muted px-4 py-3 text-sm text-muted-foreground"
            data-testid="findings-empty"
          >
            {t("filter.none")}
          </p>
        ) : (
          /*
           * There is no limit on the number of findings and there are no
           * truncated lists: a finding dropped because the interface was built
           * for a hundred makes the whole result untrustworthy. What is paced is
           * how much of it the browser is asked to do at once, and that is a
           * rendering decision rather than a limit on the product - every finding
           * ends up in the document.
           *
           * Two halves, and they answer different costs. `content-visibility` is
           * the free one: a row below the fold is skipped for layout, style and
           * paint until it comes near, while staying in the document, findable by
           * the browser's own search and reachable by Tab. The intrinsic size is
           * what a collapsed row measures, so the scrollbar does not jump as rows
           * are drawn; `auto` in front of it makes a row that has been drawn once
           * keep its real height when it is skipped again.
           *
           * While the card is opening the skipping is switched off. The card is
           * measured once, at the moment it is committed open, and flown to that
           * rectangle; a row the browser has not yet decided to draw would be
           * measured at the folded height rather than at the three lines it wraps
           * onto on a phone, and the card would land short and then step to its
           * real height - one opening seen as two.
           *
           * What it does not answer is the cost of building the rows in the first
           * place. A dissertation can return thousands of findings, and asking
           * React to mount thousands of components in one pass blocks the tab for
           * as long as it takes, however little of the result is painted - so the
           * list starts with a first slice and the rest is added in the browser's
           * idle time. The list is complete a moment later without the moment
           * being one the person spends waiting.
           */
          <ul
            ref={list}
            data-testid="finding-rows"
            className={cn(
              "finding-rows [&>li]:[contain-intrinsic-size:auto_2.75rem]",
              morphing
                ? "[&>li]:[content-visibility:visible]"
                : "[&>li]:[content-visibility:auto]",
            )}
          >
            {lines.slice(0, drawn).map((line, index) => {
              if (line.kind === "single") {
                const reference = aboutIssue.get(line.issue.issueId);
                return (
                  <IssueRow
                    key={line.issue.issueId}
                    docId={docId}
                    module={module}
                    issue={line.issue}
                    {...(reference === undefined ? {} : { reference })}
                    {...(requestId === undefined ? {} : { requestId })}
                  />
                );
              }
              if (line.kind === "group") {
                return (
                  <FindingGroup
                    key={`group:${line.code}`}
                    docId={docId}
                    module={module}
                    issues={line.issues}
                    onShowAll={() => {
                      focusAt.current = index;
                      openGroup(card, line.code);
                    }}
                  />
                );
              }
              if (line.kind === "reference") {
                return (
                  <ReferenceRow
                    key={`reference:${line.reference.referenceId}`}
                    docId={docId}
                    module={module}
                    reference={line.reference}
                    {...(requestId === undefined ? {} : { requestId })}
                  />
                );
              }
              return (
                <ReferenceGroup
                  key={`references:${line.verdict}`}
                  docId={docId}
                  module={module}
                  verdict={line.verdict}
                  references={line.references}
                  onShowAll={() => {
                    focusAt.current = index;
                    openGroup(card, `reference:${line.verdict}`);
                  }}
                />
              );
            })}
          </ul>
        )}

        <UnreadEntries docId={docId} entries={unread} />
      </div>
    </CitationsContext.Provider>
  );
}

/**
 * Over the list: the level segment when the card holds both levels, and the
 * type chips when it holds more than one kind of finding. Every number here is
 * counted over the whole result, so choosing never changes them.
 */
function FindingFilters({
  card,
  choices,
  filter,
}: {
  readonly card: string;
  readonly choices: FilterChoices;
  readonly filter: FindingFilter;
}) {
  const t = useTranslations("results.filter");
  const setLevelFilter = useUiStore((state) => state.setLevelFilter);
  const toggleTypeFilter = useUiStore((state) => state.toggleTypeFilter);

  if (!choices.levels && choices.types.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-3" data-testid="finding-filters">
      {choices.levels ? (
        <Segmented<LevelFilter>
          label={t("level")}
          value={filter.level}
          surface="card"
          className={cn("max-w-full", choices.verified > 0 ? "w-[29rem]" : "w-[22rem]")}
          onChange={(level) => setLevelFilter(card, level)}
          options={[
            {
              value: "all",
              label: t("all"),
              count: choices.all,
              testId: "level-all",
            },
            {
              value: "critical",
              label: t("critical"),
              count: choices.critical,
              testId: "level-critical",
            },
            {
              value: "warning",
              label: t("warnings"),
              count: choices.warning,
              testId: "level-warning",
            },
            ...(choices.verified > 0
              ? [
                  {
                    value: "verified" as const,
                    label: t("verified"),
                    count: choices.verified,
                    testId: "level-verified",
                  },
                ]
              : []),
          ]}
        />
      ) : null}

      {choices.types.length === 0 ? null : (
        <div role="group" aria-label={t("types")} className="flex flex-wrap gap-1.5">
          {choices.types.map((type) => (
            <TypeChip
              key={type.code}
              type={type}
              on={filter.codes.includes(type.code)}
              onToggle={() => toggleTypeFilter(card, type.code)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * One kind of finding, chosen or not. Several can be chosen at once, so each is
 * a toggle of its own rather than a position of one switch; it is drawn like the
 * other chips of the product - a pill while off, squarer and in the product
 * colour while on.
 */
function TypeChip({
  type,
  on,
  onToggle,
}: {
  readonly type: FindingType;
  readonly on: boolean;
  readonly onToggle: () => void;
}) {
  const all = useTranslations();
  const phrase = useWording();
  const shortName = `findingType.${type.first.titleKey}`;
  const name = all.has(shortName)
    ? all(shortName)
    : phrase(type.first.titleKey, type.first.params, type.code);

  return (
    <button
      type="button"
      aria-pressed={on}
      data-testid="type-chip"
      className={cn(
        "control-shape inline-flex h-8 items-center gap-1.5 border border-input bg-control-card px-3 text-xs font-semibold text-foreground [--control-h:2rem]",
        on && "border-primary bg-primary text-primary-foreground",
      )}
      onClick={onToggle}
    >
      {name}
      <span className="font-mono font-medium tabular-nums">{type.count}</span>
    </button>
  );
}

const NO_REFERENCES: readonly CheckedReference[] = [];
const NO_CITATIONS: readonly CitationEvidence[] = [];
const NO_UNREAD: readonly UnreadReference[] = [];

/** How many of a group's places are named under its sentence. */
const KEYS_SHOWN = 3;

/**
 * Two or more findings of one code, as one row: the number and the sentence in
 * the plural, the first few places, and the button that opens the group into
 * its findings in place.
 */
function FindingGroup({
  docId,
  module,
  issues,
  onShowAll,
}: {
  readonly docId: string;
  readonly module: ModuleId;
  readonly issues: readonly Issue[];
  readonly onShowAll: () => void;
}) {
  const t = useTranslations("results");
  const all = useTranslations();
  const phrase = useWording();
  const format = useFormatter();
  const first = issues[0];
  if (first === undefined) return null;
  const severity = strongest(issues);
  const count = issues.length;
  const number = (chunks: React.ReactNode) => (
    <span className="font-mono tabular-nums">{chunks}</span>
  );

  /*
   * The sentence of a group is a line of its own in the dictionary, plural
   * included, rather than the title of one finding with a number in front of
   * it. A kind of finding this release has no such line for is named by the
   * number and the title of its first finding.
   */
  const groupSentence = `findingGroup.${first.titleKey}`;
  const sentence = all.has(groupSentence)
    ? all.rich(groupSentence, { count, n: number })
    : t.rich("groupFallback", {
        count,
        title: phrase(first.titleKey, first.params, first.code),
        n: number,
      });

  return (
    <li className="finding-row" data-severity={severity} data-testid="finding-group">
      <div className="flex items-center gap-2.5 px-3.5 pt-2.5 text-sm">
        <span
          className={cn("size-2.5 shrink-0 rounded-full", TONE[severity])}
          aria-hidden="true"
        />
        <span className="sr-only">{t(`severityName.${severity}`)}: </span>
        <span className="min-w-0 flex-1 font-medium">{sentence}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 px-3.5 ps-[2.125rem] pt-2 pb-2.5">
        {issues.slice(0, KEYS_SHOWN).map((issue) => (
          <GroupKey key={issue.issueId} docId={docId} module={module} issue={issue} />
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

/**
 * Where one finding of a group is, in the fewest words that find it: the entry
 * of the bibliography it names, the words it points at, or the page.
 */
function GroupKey({
  docId,
  module,
  issue,
}: {
  readonly docId: string;
  readonly module: ModuleId;
  readonly issue: Issue;
}) {
  const t = useTranslations("results");
  const format = useFormatter();
  const resolved = useIssuePlaces(docId, module, issue.issueId);
  const places = React.useMemo(() => placesOf(resolved), [resolved]);
  const label =
    places.bibkeys[0] ??
    places.quote ??
    (places.pages.length > 0
      ? t("place.pages", {
          pages: places.pages.map((page) => format.number(page)).join(", "),
          count: places.pages.length,
        })
      : undefined);
  if (label === undefined) return null;
  return (
    <span className="finding-key" data-testid="finding-key">
      {label}
    </span>
  );
}

/**
 * The first slice of a list of findings, and how much is added to it at a time.
 *
 * The first number is what an ordinary card holds whole: most checks on most
 * documents return fewer findings than this, so for them the list is complete
 * on the first render and none of the machinery below ever runs. The second is
 * a step large enough that a list of thousands is finished in a handful of
 * steps rather than in hundreds of them.
 */
const FIRST_ROWS = 150;
const MORE_ROWS = 300;

/**
 * Runs the browser's idle time, or the nearest thing to it. `requestIdleCallback`
 * is what should pace this - the browser knows what else it has to do - and
 * Safari does not have it, where a task on the queue is still enough to let a
 * paint and a keypress through between two slices.
 */
function whenIdle(run: () => void): () => void {
  if (typeof globalThis.requestIdleCallback === "function") {
    const handle = globalThis.requestIdleCallback(run);
    return () => globalThis.cancelIdleCallback(handle);
  }
  const handle = globalThis.setTimeout(run, 32);
  return () => globalThis.clearTimeout(handle);
}

/**
 * How many rows of a list are in the document, growing until all of them are.
 *
 * It grows rather than paginates because the whole list has to be there: the
 * browser's own search has to find a finding the person half-remembers, and Tab
 * has to reach it. A "show more" button would make both of those true only for
 * the part somebody had already opened.
 */
function useRowsDrawn(total: number): number {
  const [drawn, setDrawn] = React.useState(() => Math.min(total, FIRST_ROWS));
  const [showing, setShowing] = React.useState(total);

  /*
   * Back to the first slice whenever the list itself changes. A retry brings a
   * new body, a filter or an opened group another list, and starting at the
   * count the previous list had grown to would mount a thousand rows in the one
   * render this exists to avoid - unless the new list is longer, where the rows
   * already drawn stay drawn and only what is new is paced.
   *
   * It happens while rendering rather than in an effect: an effect would draw
   * the old count once first, which for a list that has just become shorter
   * means a render of rows that are no longer there.
   */
  if (showing !== total) {
    setShowing(total);
    setDrawn(Math.min(total, Math.max(FIRST_ROWS, total > showing ? drawn : 0)));
  }

  /*
   * Each slice is drawn as a transition. Building three hundred rows is still
   * work, and in an engine where it takes a second it was a second in which
   * nothing typed or clicked was answered; as a transition React builds them in
   * pieces and lets the browser in between, and a click on a row that is
   * already there is not kept waiting for the ones that are not.
   */
  React.useEffect(() => {
    if (drawn >= total) return;
    return whenIdle(() => {
      React.startTransition(() => {
        setDrawn((current) => Math.min(total, current + MORE_ROWS));
      });
    });
  }, [drawn, total]);

  return drawn;
}
