"use client";

import * as React from "react";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  PencilIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { useTranslations } from "next-intl";
import { flushSync } from "react-dom";

import {
  motionEasing,
  motionMs,
  motionTransition,
} from "@/components/motion/transitions";
import { Button } from "@/components/ui/button";
import { checkOf } from "@/features/checks";
import { cn } from "@/lib/cn";
import {
  type Artifact,
  type ModuleId,
  type ModuleResult,
  type ModuleStatus,
  type BufferItem,
} from "@/lib/domain";
import { useIntake } from "@/features/intake/use-intake";
import { useWording } from "@/lib/i18n";
import { anchoringOf } from "@/lib/normalize";
import { useUiStore } from "@/stores";

import {
  CardCheckAgain,
  CheckAgainButton,
  CheckAgainContext,
  ClaimCoverage,
  Refusal,
  Spent,
  useCheckAgain,
} from "./check-again";
import { CiteOverlay } from "./cite-overlay";
import { RanWith } from "./details";
import { FindingsList } from "./findings-list";
import { bySeriousness, referenceSummary } from "./findings-view";
import { ReceiptActions } from "./receipt";
import { ReferenceSummaryLine } from "./reference-summary";
import { SeverityDots } from "./severity-dots";

/**
 * One check on one document. The score as a number and as a bar, the severity
 * counters as labelled dots, one headline problem in words, and a button that
 * opens the findings in place.
 */
export function CheckCard({
  docId,
  documentName,
  module,
  status,
  result,
  arrivalIndex,
  item,
  onRecheck,
}: {
  readonly docId: string;
  /** The file a check produced is named after the document it was made from. */
  readonly documentName: string;
  readonly module: ModuleId;
  readonly status: ModuleStatus;
  readonly result: ModuleResult | undefined;
  /** Stagger only the first eight modules when several finish together. */
  readonly arrivalIndex: number;
  /**
   * The document as it went into the job, for a check that names the settings
   * it ran with on its card.
   */
  readonly item?: BufferItem;
  /**
   * Runs the check again inside the job that already exists, over everything
   * it left open or over one entry: the text is not sent again and no
   * idempotency key takes part.
   */
  readonly onRecheck?: (module: ModuleId, referenceId?: string) => void;
}) {
  const t = useTranslations("results");
  const checkName = useTranslations("capabilities");
  const phrase = useWording();
  const open = useUiStore((state) => state.openCards[`${docId}:${module}`] === true);
  const toggleCard = useUiStore((state) => state.toggleCard);
  const [cardRef, morphing, toggleMorph] = useCardMorph(open, () =>
    toggleCard(docId, module),
  );

  const again = useCheckAgain(
    docId,
    module,
    status,
    onRecheck === undefined ? undefined : (referenceId) => onRecheck(module, referenceId),
  );

  const issues = result?.issues ?? [];
  /*
   * The one problem the folded card names is the most serious one in the body.
   * The module's own headline is the first finding it happened to write down,
   * which put "the same reference appears twice" over a retracted paper; it
   * stands only until the body has arrived.
   */
  const worst = bySeriousness(issues)[0];
  const headline =
    worst !== undefined
      ? phrase(worst.titleKey, worst.params, worst.code)
      : status.headlineKey === undefined
        ? undefined
        : phrase(status.headlineKey, status.headlineParams);
  /*
   * Whether the offsets in this body were counted over the text we sent. The
   * findings are shown either way - a finding withheld is a check the person
   * paid for and did not receive - but when the answer is no, they are shown
   * without places, and the card says so rather than letting a list of
   * findings with no pages beside them look like findings that have none.
   */
  const anchoring = result === undefined ? { anchored: true } : anchoringOf(result);
  /*
   * Cite opens over the page instead of unfolding in the grid. It reports
   * nothing wrong: it proposes sources, and reading one is a title, its
   * authors, where it appeared and which databases returned it - a screenful
   * per claim, which is not something a card in a row of cards can hold.
   */
  const entry = checkOf(module);
  const asOverlay = entry?.opensOver === true;
  const [citeOpen, setCiteOpen] = React.useState(false);
  /*
   * A BibCheck body lists every entry it checked, and the list opens even when
   * none of them came out wrong: the result of each entry is a result, and a
   * bibliography where every entry was found deserves to show which databases
   * found them.
   */
  const references = result?.references ?? [];
  const openable = issues.length > 0 || references.length > 0;
  /** References the sentence on this card asks the person to look at. */
  const attention =
    entry?.countsReferences === true
      ? (referenceSummary(issues, references)?.attention ?? 0)
      : 0;
  const findingCount =
    issues.length > 0
      ? issues.length
      : status.counts.critical + status.counts.warning + status.counts.info;

  const handleCardClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!openable || (!asOverlay && (open || morphing))) return;
    const target = event.target;
    if (
      target instanceof Element &&
      target.closest("button, a, input, label, select, textarea") !== null
    ) {
      return;
    }
    if (window.getSelection()?.isCollapsed === false) return;
    if (asOverlay) setCiteOpen(true);
    else toggleMorph();
  };

  const body = (
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <p className="text-xs font-semibold tracking-[0.04em] text-muted-foreground uppercase">
          {checkName(module)}
        </p>
        <StatusBadge status={status} attention={attention} />
      </div>

      {item === undefined ? null : <RanWith module={module} item={item} />}

      {/* The references in one sentence, before the score: how many were
          checked and how each came out, the serious outcomes first. */}
      {entry?.countsReferences === true && status.state === "ok" ? (
        <ReferenceSummaryLine
          issues={issues}
          references={references}
          {...(result?.verification === undefined
            ? {}
            : { total: result.verification.total })}
        />
      ) : null}

      {status.state === "skipped" ? (
        /* A check that had nothing to check is not a zero. It is the module's
           verdict, not the interface's guess, which is why it does not lie
           about a bibliography our parser failed to recognise. */
        <>
          <p className="font-mono text-3xl leading-none text-muted-foreground">—</p>
          <p className="text-sm text-muted-foreground" data-testid="skipped">
            {status.skippedReasonKey === undefined
              ? t("skipped")
              : phrase(status.skippedReasonKey, status.skippedReasonParams, t("skipped"))}
          </p>
        </>
      ) : status.state === "error" ? (
        <>
          <p className="font-mono text-3xl leading-none text-muted-foreground">—</p>
          <p className="text-sm text-critical" data-testid="module-error">
            {t("moduleFailed", { code: status.errorCode ?? "" })}
          </p>
        </>
      ) : status.score === null ? (
        <>
          <p className="font-mono text-3xl leading-none" data-testid="finding-count">
            {findingCount}
            <small className="ms-1 text-sm font-medium text-muted-foreground">
              {entry?.counts === "claims"
                ? t("claimsLabel", { count: findingCount })
                : t("findingsLabel", { count: findingCount })}
            </small>
          </p>
          <p className="text-xs text-muted-foreground">
            {entry?.counts === "claims" ? t("citeNoScore") : t("checkNoScore")}
          </p>
          {headline === undefined ? null : (
            <p className="text-sm leading-[1.45]" data-testid="headline">
              {headline}
            </p>
          )}
        </>
      ) : (
        <>
          <Score score={status.score} />
          <SeverityDots counts={status.counts} />
          {headline === undefined ? null : (
            <p className="text-sm leading-[1.45]" data-testid="headline">
              {headline}
            </p>
          )}
        </>
      )}
    </>
  );

  return (
    <CheckAgainContext.Provider value={again}>
      <m.div
        ref={cardRef}
        data-testid="check-card"
        data-module={module}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          ...motionTransition.morph,
          delay: Math.min(arrivalIndex, 7) * 0.07,
        }}
        onClick={handleCardClick}
        className={cn(
          // The card carries its own width, so the row it stands in can be a
          // wrapping row that centres what is on it - including the last one,
          // which is the row a grid leaves hanging off the left.
          "flex w-full flex-col gap-2.5 rounded-lg border bg-card p-3.5 transition-[background-color,border-color,box-shadow] sm:w-[21rem]",
          openable &&
            !open &&
            !morphing &&
            "cursor-pointer hover:border-primary/50 hover:bg-[color-mix(in_srgb,var(--muted)_40%,var(--card))] hover:shadow-[var(--elevation-md)]",
          open && "sm:w-full",
        )}
      >
        {/* While it is folded the card is a summary with one purpose - to open -
          so the whole of it is that button. Once open it holds rows a person is
          reading, and only its own button folds it again. */}
        {body}
        {result?.verification !== undefined && references.length > 0 ? (
          <ReceiptActions
            docId={docId}
            module={module}
            verification={result.verification}
            references={references}
          />
        ) : null}
        {status.state !== "ok" ? null : asOverlay ? (
          <ClaimCoverage claims={result?.claims} />
        ) : (
          <CardCheckAgain references={references} listOpen={open} />
        )}

        {openable && asOverlay ? (
          <Button
            type="button"
            variant="outlinedOnCard"
            size="sm"
            className="self-start"
            data-testid="open-cite"
            onClick={() => setCiteOpen(true)}
          >
            <ChevronRightIcon aria-hidden="true" />
            {t("open", { count: issues.length })}
          </Button>
        ) : null}

        {openable && !asOverlay ? (
          <Button
            type="button"
            variant="outlinedOnCard"
            size="sm"
            className="self-start"
            aria-expanded={open}
            onClick={toggleMorph}
          >
            {open ? (
              <ChevronDownIcon aria-hidden="true" />
            ) : (
              <ChevronRightIcon aria-hidden="true" />
            )}
            {open
              ? t("close")
              : issues.length > 0
                ? t("open", { count: issues.length })
                : t("reference.show", { count: references.length })}
          </Button>
        ) : null}

        {/* The body describes a different text than the one on screen, so every
          place in it points into a document that does not exist here. The
          identifier of the request that brought it is on the card, because it
          is the one thing a person can put in a message to us that names what
          they actually received. */}
        {!anchoring.anchored ? (
          <p
            role="status"
            data-testid="not-anchored"
            className="flex items-start gap-2 rounded-lg border border-warning-border bg-warning-soft p-2.5 text-xs text-warning"
          >
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              {anchoring.reason === "offsetUnit"
                ? t("notAnchoredUnit")
                : t("notAnchoredText")}
              {result?.requestId === undefined ? null : (
                <>
                  {" "}
                  <span className="font-mono break-all">{result.requestId}</span>
                </>
              )}
            </span>
          </p>
        ) : null}

        {/* A file this check produced - a corrected bibliography, a generated
          glossary - is a text of its own and not the manuscript, so it opens in
          the editor of its own. Reading it, correcting it and saving it all
          happen there, because the editor is the one place a document is
          downloaded from. */}
        {(result?.artifacts ?? []).map((artifact, index) => (
          <OpenArtifactButton
            key={index}
            docId={docId}
            documentName={documentName}
            module={module}
            artifact={artifact}
          />
        ))}

        {/* The button lives only on a module in state `error`; when the server
          says the attempts are spent it goes, and a sentence stands there. */}
        {status.state === "error" && again !== null ? (
          again.spent === undefined ? (
            <CheckAgainButton
              busy={again.busy}
              working={again.busy}
              size="sm"
              className="w-full"
              testId="retry-module"
              onPress={() => again.ask()}
            >
              {t("retryModule")}
            </CheckAgainButton>
          ) : (
            <Spent attempts={again.spent.attempts} />
          )
        ) : null}
        {status.state === "error" && again?.refused !== undefined ? (
          <Refusal code={again.refused.code ?? ""} />
        ) : null}

        {open && !asOverlay ? (
          <FindingsList
            docId={docId}
            module={module}
            issues={issues}
            references={references}
            {...(result?.citations === undefined ? {} : { citations: result.citations })}
            {...(result?.unreadReferences === undefined
              ? {}
              : { unread: result.unreadReferences })}
            morphing={morphing}
            {...(result?.requestId === undefined ? {} : { requestId: result.requestId })}
          />
        ) : null}

        {asOverlay ? (
          <CiteOverlay
            open={citeOpen}
            docId={docId}
            documentName={documentName}
            result={result}
            onClose={() => setCiteOpen(false)}
          />
        ) : null}
      </m.div>
    </CheckAgainContext.Provider>
  );
}

/**
 * The file the check wrote, taken into the browser as a text and opened. The
 * server sends it as text and the browser assembles the file; there is no
 * address anywhere from which the contents of a manuscript come back off a
 * server.
 */
function OpenArtifactButton({
  docId,
  documentName,
  module,
  artifact,
}: {
  readonly docId: string;
  readonly documentName: string;
  readonly module: ModuleId;
  readonly artifact: Artifact;
}) {
  const t = useTranslations("results");
  const phrase = useWording();
  const { adoptArtifact } = useIntake();
  const openOverlay = useUiStore((state) => state.openOverlay);

  return (
    <Button
      type="button"
      variant="outlinedOnCard"
      size="sm"
      className="self-start"
      data-testid="open-artifact"
      onClick={() => {
        void adoptArtifact({
          docId,
          module,
          name: `${baseName(documentName)}-${module}.${artifact.kind}`,
          format: artifact.kind,
          text: artifact.content,
        }).then((id) => openOverlay({ docId: id }));
      }}
    >
      <PencilIcon aria-hidden="true" />
      {/* The module says what the file is by a dictionary key - "the corrected
          bibliography", "the generated glossary" - and the button says that.
          A key this release has no wording for falls back to naming the format,
          which is the least a person needs to know before opening it. */}
      {phrase(
        artifact.labelKey,
        undefined,
        t("openArtifact", {
          extension: artifact.kind,
        }),
      )}
    </Button>
  );
}

/** The document's name without its extension, so the new one is not a second. */
function baseName(name: string): string {
  return name.replace(/\.[A-Za-z0-9]+$/, "");
}

type MorphRun = {
  readonly card: Animation;
  readonly siblings: readonly Animation[];
  readonly placeholder: HTMLDivElement;
};

/**
 * The card is the one surface whose final grid column has no intermediate
 * value. Commit the final layout, hold its cell with a placeholder, then move
 * the real box between the measured rectangles. Width and height are animated
 * as real dimensions, so text is never stretched by `scale`.
 */
function useCardMorph(open: boolean, commit: () => void) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const run = React.useRef<MorphRun | null>(null);
  const [morphing, setMorphing] = React.useState(false);
  const reducedMotion = useReducedMotion();

  const clearRun = React.useCallback((cancel: boolean) => {
    const active = run.current;
    if (active === null) return;
    run.current = null;
    if (cancel) {
      active.card.cancel();
      active.siblings.forEach((animation) => animation.cancel());
    }
    active.placeholder.remove();
    const card = ref.current;
    if (card !== null) {
      Object.assign(card.style, {
        position: "",
        insetInlineStart: "",
        top: "",
        width: "",
        height: "",
        margin: "",
        zIndex: "",
        overflow: "",
      });
    }
  }, []);

  React.useEffect(() => () => clearRun(true), [clearRun]);

  const toggle = () => {
    const card = ref.current;
    if (card === null || reducedMotion) {
      commit();
      return;
    }

    // If the direction changes mid-flight, these are the visible positions,
    // not the abandoned animation's original endpoints.
    const cardBefore = card.getBoundingClientRect();
    const candidates = new Set<HTMLElement>();
    for (
      let node: HTMLElement | null = card;
      node !== null && !node.hasAttribute("data-workspace-screen");
      node = node.parentElement
    ) {
      const parent = node.parentElement;
      if (parent === null) break;
      Array.from(parent.children).forEach((sibling) => {
        if (sibling !== node && sibling instanceof HTMLElement) candidates.add(sibling);
      });
    }
    const moving = Array.from(candidates);
    const before = moving.map((element) => element.getBoundingClientRect());

    clearRun(true);
    flushSync(() => {
      setMorphing(true);
      commit();
    });

    const cardAfter = card.getBoundingClientRect();

    const placeholder = document.createElement("div");
    placeholder.setAttribute("aria-hidden", "true");
    placeholder.style.width = `${cardAfter.width}px`;
    placeholder.style.height = `${cardAfter.height}px`;
    if (!open) placeholder.style.gridColumn = "1 / -1";
    card.parentElement?.insertBefore(placeholder, card);

    const flying = {
      position: "fixed",
      insetInlineStart: "0px",
      top: "0px",
      width: `${cardBefore.width}px`,
      height: `${cardBefore.height}px`,
      margin: "0px",
      zIndex: "3",
      overflow: "hidden",
    };
    Object.assign(card.style, flying);

    // Containment can change the origin of a fixed descendant. Measure that
    // origin rather than assuming it is the viewport.
    const origin = card.getBoundingClientRect();
    const from = {
      x: cardBefore.left - origin.left,
      y: cardBefore.top - origin.top,
    };
    card.style.insetInlineStart = `${from.x}px`;
    card.style.top = `${from.y}px`;

    // The rectangle measured above is the one the card lands on: the rows of
    // the list are laid out at once while the card is moving, rather than
    // waiting for the browser to decide they are worth drawing.
    const to = {
      x: cardAfter.left - origin.left,
      y: cardAfter.top - origin.top,
    };
    const cardAnimation = card.animate(
      [
        {
          insetInlineStart: `${from.x}px`,
          top: `${from.y}px`,
          width: `${cardBefore.width}px`,
          height: `${cardBefore.height}px`,
        },
        {
          insetInlineStart: `${to.x}px`,
          top: `${to.y}px`,
          width: `${cardAfter.width}px`,
          height: `${cardAfter.height}px`,
        },
      ],
      {
        duration: motionMs.morph,
        easing: motionEasing.morph,
      },
    );
    const siblingAnimations = moving.flatMap((element, index) => {
      const oldRect = before[index];
      if (oldRect === undefined) return [];
      const newRect = element.getBoundingClientRect();
      const x = oldRect.left - newRect.left;
      const y = oldRect.top - newRect.top;
      if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) return [];
      return [
        element.animate(
          [{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }],
          {
            duration: motionMs.morph,
            easing: motionEasing.morph,
          },
        ),
      ];
    });
    run.current = { card: cardAnimation, siblings: siblingAnimations, placeholder };
    cardAnimation.onfinish = () => {
      siblingAnimations.forEach((animation) => animation.cancel());
      clearRun(false);
      setMorphing(false);
    };
  };

  return [ref, morphing, toggle] as const;
}

/**
 * The colour comes from the semantic scale and never from the accent colour:
 * red below 50, amber to 79, green from 80. Cite has no score at all, and a
 * card without one is a normal sight rather than a data defect.
 */
function Score({ score }: { readonly score: number }) {
  const t = useTranslations("results");

  const tone = score < 50 ? "bg-critical" : score < 80 ? "bg-warning" : "bg-ok";
  return (
    <div>
      <p
        className="font-mono text-3xl leading-none font-semibold tracking-[-0.03em]"
        aria-label={t("scoreOutOf", { score })}
      >
        {score}
        {/* The scale is named rather than turned into a percentage: the
            contract defines `score` as 0-100 with no unit, and "%" would assert
            a proportion of something the server never states. */}
        <small className="ms-0.5 text-sm font-medium tracking-normal text-muted-foreground">
          /100
        </small>
      </p>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full", tone)} style={{ width: `${score}%` }} />
      </div>
    </div>
  );
}

export function StatusBadge({
  status,
  attention,
}: {
  readonly status: ModuleStatus;
  readonly attention: number;
}) {
  const t = useTranslations("results.status");
  const kind =
    status.state === "skipped"
      ? "notChecked"
      : status.state === "error"
        ? "failed"
        : status.score === null
          ? "noScore"
          : status.score < 50
            ? "critical"
            : // "Clear" beside a critical finding is a contradiction on one card:
              // a high score with one in it still needs work.
              status.score < 80 || status.counts.critical > 0
              ? "warning"
              : // Nor beside "1 reference needs a look": a year one off or a
                // reference no database answered for does not lower the score.
                attention > 0
                ? "look"
                : "clear";
  const tone =
    kind === "critical" || kind === "failed"
      ? "border-critical-border bg-critical-soft text-critical"
      : kind === "warning"
        ? "border-warning-border bg-warning-soft text-warning"
        : kind === "clear"
          ? "border-ok-border bg-ok-soft text-ok"
          : kind === "noScore"
            ? "border-primary/30 bg-primary-soft text-primary"
            : "border-border bg-muted text-muted-foreground";
  const label =
    kind === "critical"
      ? t("critical")
      : kind === "warning"
        ? t("warning")
        : kind === "clear"
          ? t("clear")
          : kind === "look"
            ? t("look")
            : kind === "noScore"
              ? t("noScore")
              : kind === "notChecked"
                ? t("notChecked")
                : t("failed");

  return (
    <span
      className={cn("shrink-0 rounded-sm border px-1.5 py-0.5 text-xs font-medium", tone)}
    >
      {label}
    </span>
  );
}
