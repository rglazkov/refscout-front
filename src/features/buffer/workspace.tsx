"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { ColumnsIcon, SearchIcon } from "lucide-react";
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/motion/collapse";
import { FIRST_SCREEN_SLOTS } from "@/components/shell/first-screen";
import { MotionProvider } from "@/components/motion/motion-provider";
import { ZoneBoundary } from "@/components/shell/zone-boundary";
import {
  cancelJob,
  getEntitlements,
  getSampleFile,
  isTerminal,
  retryModule,
  startApiSource,
} from "@/lib/api";
import { forgetPlaces } from "@/lib/anchor";
import { setCurrentCheckAside, useRestoredSession } from "@/lib/boot";
import { useOnline } from "@/lib/offline";
import { useTabRole } from "@/lib/tabs";
import { type ModuleId, type ModuleResult } from "@/lib/domain";
import { type StoredBody } from "@/lib/storage";
import { SessionNotice } from "@/features/auth/session-notice";
import { ReportProblemButton } from "@/features/feedback/report-problem";
import { useSession } from "@/features/auth/use-session";
import { TextOverlay } from "@/features/editor/text-overlay";
import { DropZone } from "@/features/intake/drop-zone";
import { IntakeProvider } from "@/features/intake/intake-context";
import { PasteOverlay } from "@/features/intake/paste-overlay";
import { useIntake } from "@/features/intake/use-intake";
import { Progress } from "@/features/job/progress";
import { LaunchRow } from "@/features/job/launch-row";
import { AddChecksDialog, addableDocuments } from "@/features/job/add-checks";
import { useJob } from "@/features/job/use-job";
import { useRun } from "@/features/job/use-run";
import { AccessDialog } from "@/features/plan/access-dialog";
import { ResultsScreen } from "@/features/results/results-screen";
import {
  mainItems,
  useBufferStore,
  useEntitlementsStore,
  useIntakeDraftStore,
  useJobStore,
  useUiStore,
} from "@/stores";

import { BufferList } from "./buffer-list";
import { OtherTabCurtain } from "./other-tab";
import { PreviousCheckRow } from "./previous-check";
import { StorageNotice } from "./storage-notice";
import { ZoneDock } from "./zone-dock";

/*
 * The two modes of the working screen, fetched when one is entered. Neither is
 * on the way to a check, and the comparison brings a whole merge editor with
 * it, so nothing of either is downloaded by a person who came to check a
 * manuscript.
 */
const ScoutScreen = dynamic(
  () => import("@/features/scout/scout-screen").then((module) => module.ScoutScreen),
  { ssr: false },
);

const DiffScreen = dynamic(
  () => import("@/features/diff/diff-screen").then((module) => module.DiffScreen),
  { ssr: false },
);

/**
 * The working screen. Four zones from top to bottom in the order the person
 * acts in - intake, buffer, plan, run - and they do not replace one another:
 * the drop zone stays on screen while the buffer fills, and the list stays
 * where it is when the next document is added.
 *
 * The whole of the working area is replaced by exactly one thing: a run that
 * is under way, which then becomes the results without the screen being
 * rebuilt.
 */
export default function Workspace() {
  // One client for the tab. Server state belongs to Query and browser state to
  // Zustand, and the boundary is not negotiable.
  const [client] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // A refusal carrying an HTTP status is never repeated: the server
            // has made its decision and repeating will not change it.
            retry: false,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  /*
   * The data source is started as the screen is drawn, and the screen does not
   * wait for it. Every request waits for it instead, so none can leave for the
   * real address before the mock is in control.
   *
   * Against the real server this call does nothing at all; against the mock it
   * registers a service worker, and how long that takes is the browser's
   * business - seconds on a busy machine, for ever with no network or a
   * registration that never answers. A screen that waited for it was a blank
   * tab for all that time, with somebody's manuscript in the storage behind
   * it. Started here, it is usually in control before anybody presses
   * anything; what actually needs a server says so where it is pressed.
   */
  React.useEffect(() => {
    void startApiSource().catch(() => undefined);
  }, []);

  return (
    <QueryClientProvider client={client}>
      <MotionProvider>
        <WorkspaceBody />
      </MotionProvider>
    </QueryClientProvider>
  );
}

/**
 * The two cells of the first screen that the page left for this screen to fill,
 * found once the screen is in the page. A page without them - none today - gets
 * the zone in the flow of the screen instead, and no mode buttons.
 */
function useFirstScreenSlots(): {
  readonly zone: HTMLElement | null;
  readonly modes: HTMLElement | null;
} {
  // This screen is drawn in the browser only, after the page around it is in
  // place, so the cells are there to be found on the first render.
  const [slots] = React.useState(() => ({
    zone: document.getElementById(FIRST_SCREEN_SLOTS.zone),
    modes: document.getElementById(FIRST_SCREEN_SLOTS.modes),
  }));
  return slots;
}

function WorkspaceBody() {
  const t = useTranslations("workspace");
  const offline = useTranslations("workspace.offline");
  const locale = useLocale();
  const items = useBufferStore((state) => state.items);
  // The screen is empty or not by the documents in it. What hangs off a
  // document is on that document's card and never on its own.
  const documents = mainItems(items);
  const clearBuffer = useBufferStore((state) => state.clear);
  const handle = useJobStore((state) => state.job);
  const earlier = useJobStore((state) => state.earlier);
  const resetJob = useJobStore((state) => state.reset);
  const dropLatest = useJobStore((state) => state.dropLatest);
  const closeOverlay = useUiStore((state) => state.closeOverlay);
  const mode = useUiStore((state) => state.mode);
  const setMode = useUiStore((state) => state.setMode);
  const intake = useIntake();
  const { addFiles } = intake;
  const run = useRun(locale);
  const { job, latest, error: jobError, gone } = useJob(handle, earlier);
  /*
   * The previous session, read back before anything is drawn. Showing an empty
   * buffer first and filling it a moment later would tell somebody their
   * documents were gone and then take it back.
   */
  const restored = useRestoredSession();
  const role = useTabRole();
  const connected = useOnline();
  const [pasting, setPasting] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const setPasteText = useIntakeDraftStore((state) => state.setText);
  const queries = useQueryClient();
  const setEntitlements = useEntitlementsStore((state) => state.set);
  const slots = useFirstScreenSlots();
  // What the zone is drawn into, moved whole between its two places.
  const [zoneHost] = React.useState(() => document.createElement("div"));
  const screen = React.useRef<HTMLDivElement | null>(null);

  /*
   * Who is signed in, asked before anything else happens on this screen. The
   * answer carries the CSRF token that every mutating request has to send, so a
   * run pressed before it came back would be refused for a reason the person
   * has no way to act on.
   */
  useSession();

  const entitlementQuery = useQuery({
    queryKey: ["entitlements"],
    queryFn: ({ signal }) => getEntitlements({ signal }),
    staleTime: 60_000,
  });
  React.useEffect(() => {
    if (entitlementQuery.data !== undefined) setEntitlements(entitlementQuery.data);
  }, [entitlementQuery.data, setEntitlements]);

  // Pasting adds a document to the buffer, and the buffer is on screen only
  // while there is no job. Left listening, Ctrl+V on the progress or the
  // results opens the paste overlay and files the text into a list nobody can
  // see.
  const buffering = handle === null && mode === "buffer";
  React.useEffect(() => {
    if (!buffering) return;
    const handlePaste = (event: ClipboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest("input, textarea, [role='textbox']") !== null)
      ) {
        return;
      }

      const files = Array.from(event.clipboardData?.files ?? []);
      if (files.length > 0) {
        event.preventDefault();
        void addFiles(files);
        return;
      }

      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (text === "") return;
      event.preventDefault();
      setPasteText(text);
      setPasting(true);
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [addFiles, buffering, setPasteText]);

  /*
   * What is under way is the latest job alone. Checks added from the results
   * run beside findings that are already final, so the progress, the cancel
   * and a failure of the whole run all belong to that job, and the findings of
   * the jobs before it stay on screen through all three. A finished check that
   * is being run again over what it left open is not a run in this sense: its
   * card says so itself, and the results stay the screen.
   */
  const running = latest !== null && !isTerminal(latest.state);
  const starting = handle !== null && latest === null && !gone;
  /*
   * Leaving the latest job. With results behind it, the person goes back to
   * them; with none, back to the buffer, whose contents are intact.
   */
  const leaveLatest = earlier.length > 0 ? dropLatest : resetJob;
  // Checks can be added while some document has one left to run on the text
  // that was sent.
  const canAdd =
    job !== null && addableDocuments(job, items).some((document) => !document.edited);

  const cancel = useMutation({
    mutationFn: () => cancelJob(handle?.jobId ?? "", handle?.jobToken ?? ""),
    onSuccess: () => {
      // Cancelling returns the person to where they pressed the run from: the
      // buffer with its contents intact, or the results the added checks were
      // meant to join.
      leaveLatest();
    },
  });

  /**
   * The job that ran this check on this document: the latest one that names
   * it. A retry goes to that job, under that job's own token.
   */
  const ownerOf = (docId: string, module: ModuleId) =>
    [...earlier, ...(handle === null ? [] : [handle])]
      .reverse()
      .find(
        (entry) =>
          entry.status?.documents.find((document) => document.docId === docId)?.modules[
            module
          ] !== undefined,
      ) ?? handle;

  // A failed module is re-run inside the job that ran it: the text is not sent
  // again, and no new job is created for it.
  const retry = useMutation({
    // Named down to the document. Omitting the document means every document
    // where the module failed, and a buffer of five manuscripts with one broken
    // check would re-run four that are already finished.
    mutationFn: async (input: { readonly docId: string; readonly module: ModuleId }) => {
      const owner = ownerOf(input.docId, input.module);
      const status = await retryModule(
        owner?.jobId ?? "",
        input.module,
        owner?.jobToken ?? "",
        [input.docId],
      );
      return { owner, status };
    },
    onSuccess: ({ owner, status }) => {
      if (status !== undefined) {
        useJobStore.getState().setJobStatus(status);
        queries.setQueryData(["job", owner?.jobId], status);
      }
      void queries.invalidateQueries({ queryKey: ["job", owner?.jobId] });
    },
  });

  const newCheck = () => {
    // The finished check is set aside before the buffer empties, so that what
    // the emptying leaves behind is exactly the check that was marked.
    setCurrentCheckAside(bodiesInHand(queries));
    clearBuffer();
    resetJob();
    // The places go with the findings they belonged to: a place kept past the
    // run that produced it points into a document that is no longer here.
    forgetPlaces();
    closeOverlay();
  };

  const empty = documents.length === 0;

  /*
   * The first document has arrived and the zone has come to rest above it, so
   * the focus goes to that document: the control that brought it in has either
   * left with the first screen or moved, and the next thing to do is about the
   * document. A dialogue that is still open keeps the focus it holds.
   */
  const focusFirstDocument = () => {
    if (document.querySelector('[role="dialog"], [role="alertdialog"]') !== null) return;
    screen.current
      ?.querySelector<HTMLElement>('[data-testid="document-card"] button')
      ?.focus({ preventScroll: true });
  };

  const intakeZone = (
    <ZoneBoundary zone="intake">
      <DropZone
        onFiles={(files) => void intake.addFiles(files)}
        onPaste={() => setPasting(true)}
        onSample={async () => {
          await intake.addFiles([await getSampleFile(locale)]);
        }}
        refusals={intake.refusals}
        busy={intake.busy}
        compact={!empty}
      />
    </ZoneBoundary>
  );

  /*
   * The two modes stand under the lead while the buffer is empty, and they
   * leave with the rest of the first screen: once a manuscript is here, a
   * control that replaces the working area reads as a threat to it. Bringing a
   * text in stays inside the zone, where all three ways of doing it live. Kept
   * in the page while the first screen folds away, and out of reach the whole
   * time, so the fold is one movement and nobody tabs into it.
   */
  const modeEntries = (
    <div id="mode-entries" className="flex flex-wrap gap-2.5" inert={!empty}>
      <Button
        type="button"
        variant="tonal"
        className="h-13 flex-1 gap-2.5 pr-[1.375rem] pl-[1.125rem] text-base [--control-h:3.25rem] nav:flex-none [&_svg]:size-5"
        data-testid="enter-scout"
        onClick={() => setMode("scout")}
      >
        <SearchIcon aria-hidden="true" />
        {t("modes.scout")}
      </Button>
      <Button
        type="button"
        variant="tonal"
        className="h-13 flex-1 gap-2.5 pr-[1.375rem] pl-[1.125rem] text-base [--control-h:3.25rem] nav:flex-none [&_svg]:size-5"
        data-testid="enter-diff"
        onClick={() => setMode("diff")}
      >
        <ColumnsIcon aria-hidden="true" />
        {t("modes.diff")}
      </Button>
      <PreviousCheckRow />
    </div>
  );

  if (!restored) return null;

  // The tab that does not hold the right to write shows the curtain in place of
  // the working area, and nothing else: an editor that takes keystrokes it
  // cannot record is the one way an applied edit disappears without a word.
  if (role !== "writer") return <OtherTabCurtain />;

  return (
    <IntakeProvider value={intake}>
      <div
        ref={screen}
        data-workspace-screen
        data-workspace-state={
          mode !== "buffer"
            ? mode
            : handle === null
              ? documents.length === 0
                ? "empty"
                : "buffer"
              : running
                ? "running"
                : "results"
        }
      >
        {mode === "scout" ? (
          <ZoneBoundary zone="scout">
            <ScoutScreen onBack={() => setMode("buffer")} />
          </ZoneBoundary>
        ) : null}

        {mode === "diff" ? (
          <ZoneBoundary zone="diff">
            <DiffScreen onBack={() => setMode("buffer")} />
          </ZoneBoundary>
        ) : null}

        {mode === "buffer" && handle === null ? (
          <>
            {/* On the empty first screen the zone stands in the right-hand
                column and the mode buttons under the lead; once a document is
                here the zone travels to the strip above the list, and the
                buttons leave with the rest of the first screen. */}
            {createPortal(intakeZone, zoneHost)}
            <ZoneDock
              host={zoneHost}
              column={slots.zone}
              place={empty && slots.zone !== null ? "column" : "strip"}
              onArrived={focusFirstDocument}
            />
            {slots.modes === null ? null : createPortal(modeEntries, slots.modes)}

            <Collapse open={documents.length > 0}>
              {/* The list of documents and the button that sends them fail
                  apart from the drop zone above: a card that cannot be drawn
                  must not take away the way to bring the next document in. */}
              <ZoneBoundary zone="buffer">
                <BufferList />
              </ZoneBoundary>
              <ZoneBoundary zone="job">
                <LaunchRow
                  items={items}
                  pending={run.pending}
                  failure={run.failure}
                  onRun={(sending, buffer) => run.run(sending, buffer)}
                />
              </ZoneBoundary>
            </Collapse>
          </>
        ) : null}

        {/* A session that ended between two polls. It is a line above the work
            rather than a screen in place of it: what is on screen at that
            moment is a check somebody is waiting for, and the findings that
            have already arrived stay readable and exportable. */}
        <SessionNotice error={jobError} />

        {/* Said only when it is true: the browser is not keeping anything, or a
            change of schema could not carry the saved documents across. */}
        <StorageNotice />

        {/* One flag behind this and behind the run button alike, so the screen
            cannot end up saying "no connection" beside an eager "Run the
            check". What is named is what stops: everything else here was
            already being done in the browser. */}
        {connected ? null : (
          <p
            role="status"
            data-testid="offline-banner"
            className="mt-4 rounded-xl border border-warning-border bg-warning-soft p-3.5 text-sm"
          >
            {offline("banner")}
          </p>
        )}

        {/* A job the server no longer has. It is the ordinary end of one - they
            do not live for ever - so the findings that arrived stay on screen
            and stay exportable, and the sentence offers the run again. */}
        {gone ? (
          <p
            role="status"
            data-testid="job-gone"
            className="mt-4 rounded-xl border border-warning-border bg-warning-soft p-3.5 text-sm"
          >
            {t("jobGone")}
          </p>
        ) : null}

        {mode === "buffer" && starting ? (
          <p className="mt-6 text-sm text-muted-foreground">{t("starting")}</p>
        ) : null}

        {mode !== "buffer" || job === null ? null : (
          <div className="mt-6">
            <Collapse open={running}>
              {/* The run and its findings fail apart: the cards that have
                  already arrived stay readable when one of them cannot be
                  drawn, and the progress of the rest keeps running. */}
              {latest === null ? null : (
                <ZoneBoundary zone="job">
                  <Progress
                    status={latest}
                    onCancel={() => cancel.mutate()}
                    cancelling={cancel.isPending}
                  />
                </ZoneBoundary>
              )}
            </Collapse>

            {latest?.state === "failed" ? (
              /* A job that failed as a whole gets its own screen: the code, the
                 request identifier, and a buffer that is still intact. "Run
                 again" makes a new job with a new key - the old one is dead and
                 there is nothing to repeat under its key. */
              <div
                role="alert"
                data-testid="job-failed"
                className="rounded-xl border border-critical-border bg-critical-soft p-4"
              >
                <p className="font-medium text-critical">{t("failedTitle")}</p>
                <p className="mt-1 text-sm">{t("failedBody", { jobId: latest.id })}</p>
                {/* Back to the buffer, and the offer to tell us about it. The
                    report carries the identifier of the poll that brought the
                    failure, and support finds the case in the logs by it.
                    Nothing here says what the attempt cost: the server counts
                    what was spent and the client is not told. */}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outlined"
                    size="sm"
                    onClick={leaveLatest}
                  >
                    {earlier.length > 0 ? t("backToResults") : t("backToBuffer")}
                  </Button>
                  <ReportProblemButton
                    variant="outlined"
                    {...(latest.requestId === undefined
                      ? {}
                      : { requestId: latest.requestId })}
                  />
                </div>
              </div>
            ) : (
              <ZoneBoundary zone="results">
                <ResultsScreen
                  job={job}
                  running={running || starting}
                  onNewCheck={newCheck}
                  onRetryModule={(docId, module) => retry.mutate({ docId, module })}
                  {...(canAdd ? { onAddChecks: () => setAdding(true) } : {})}
                />
              </ZoneBoundary>
            )}
          </div>
        )}

        <PasteOverlay
          open={pasting}
          onClose={() => setPasting(false)}
          onAdd={(text, name, format) => void intake.addText(text, name, format)}
        />
        {job === null ? null : (
          <AddChecksDialog
            open={adding}
            onOpenChange={setAdding}
            job={job}
            pending={run.pending}
            failure={run.failure}
            onRun={(sending, buffer) => run.run(sending, buffer)}
          />
        )}
        <TextOverlay results={job?.results ?? {}} />
        <AccessDialog />
      </div>
    </IntakeProvider>
  );
}

/**
 * The bodies the screen holds, under the addresses they came from. Setting a
 * check aside keeps them with it, so that opening it again shows its findings
 * without fetching them, in a browser that is not saving as well.
 */
function bodiesInHand(queries: QueryClient): readonly StoredBody[] {
  return queries
    .getQueriesData<ModuleResult | null>({ queryKey: ["job-result"] })
    .flatMap(([key, body]) => {
      const [, , docId, module, ref, attempt] = key;
      // An address a retry has replaced gave back nothing, and there is nothing
      // of it to keep.
      if (
        body === undefined ||
        body === null ||
        typeof docId !== "string" ||
        typeof ref !== "string" ||
        typeof attempt !== "number"
      ) {
        return [];
      }
      return [{ docId, module: module as ModuleId, ref, attempt, body }];
    });
}
