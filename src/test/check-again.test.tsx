// @vitest-environment jsdom
import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { HttpResponse, http } from "msw/http";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { useJob } from "@/features/job/use-job";
import { useRecheck } from "@/features/job/use-recheck";
import { ResultsScreen } from "@/features/results/results-screen";
import type * as Api from "@/lib/api";
import { getModuleResult, retryModule, submitJob } from "@/lib/api";
import { setRestoredBodies } from "@/lib/boot/restore";
import { type JobStatus, type ModuleId, defaultOptions, resultKey } from "@/lib/domain";
import { attemptOf, type StoredBody } from "@/lib/storage";
import { useJobStore, useUiStore } from "@/stores";

import messages from "../messages/en.json";
import { handlers, resetMockServer } from "./msw/handlers";
import { scenarios } from "./msw/handlers.gen";

/*
 * How long to wait between two polls is a rule with tests of its own. Here the
 * polls follow one another at once, so what is timed is the product's order of
 * events and not its pauses.
 */
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof Api>()),
  nextPollDelayMs: () => 40,
}));

/**
 * Checking again what a finished check left open, from the button to the new
 * result, against the mock server: the requests, the polls and the bodies are
 * the ones the product makes.
 */
const DOC = "7d0c5a1e-1111-4a4a-8a8a-000000000001";
const CITED = "7d0c5a1e-1111-4a4a-8a8a-000000000002";

/** Ten entries: the third is left unchecked and the tenth partly compared. */
const bibliography = (third = "third") =>
  ["one", "two", third, "four", "five", "six", "seven", "eight", "nine", "ten"]
    .map((key) => `@article{${key}, title={The title of ${key}}, year={2016}}`)
    .join("\n");

const sentences = Array.from(
  { length: 40 },
  (_, at) => `Sentence number ${String(at)} claims something.`,
).join(" ");

const server = setupServer(...handlers);
/** Every retry that left, with its body. */
let retries: { url: string; body: unknown }[] = [];

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterAll(() => server.close());

beforeEach(() => {
  resetMockServer();
  retries = [];
  setRestoredBodies([]);
  useJobStore.getState().reset();
  useUiStore.setState({ openCards: {}, openIssues: {}, openGroups: {} });
  server.events.on("request:start", ({ request }) => {
    if (!request.url.endsWith("/retry")) return;
    const url = request.url;
    void request
      .clone()
      .json()
      .then((body: unknown) => retries.push({ url, body }));
  });
});

afterEach(() => {
  cleanup();
  server.events.removeAllListeners();
  server.resetHandlers();
});

/** A job sent to the mock server and left for the screen to poll. */
async function submit(
  text = bibliography(),
  docId = DOC,
  check: ModuleId = "bibcheck",
): Promise<void> {
  const { jobId, jobToken } = await submitJob(
    {
      locale: "en",
      documents: [
        {
          docId,
          name: "refs.bib",
          role: "bibliography",
          format: "bib",
          checks: [check],
          options: defaultOptions,
          text,
          textSha256: "0".repeat(64),
          cpLength: text.length,
        },
      ],
    },
    { idempotencyKey: crypto.randomUUID() },
  );
  useJobStore.getState().setJob({ jobId, jobToken });
}

function Screen() {
  const handle = useJobStore((state) => state.job);
  const earlier = useJobStore((state) => state.earlier);
  const { job } = useJob(handle, earlier);
  const recheck = useRecheck();
  if (job === null) return null;
  return (
    <ResultsScreen job={job} running={false} onNewCheck={() => {}} onRecheck={recheck} />
  );
}

function show() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  return render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <QueryClientProvider client={client}>
        <Screen />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

const card = () => screen.getByTestId("check-card");
const verdicts = () => screen.getByTestId("reference-counts").textContent;
const moduleNow = () =>
  useJobStore.getState().job?.status?.documents[0]?.modules.bibcheck;

async function finished(): Promise<void> {
  await screen.findByTestId("reference-counts");
}

/**
 * Opens the card's list, and the groups that fold entries of one verdict
 * together. The card is opened through the store: pressed, it flies to its
 * open shape, and there is nothing to fly in a document with no layout.
 */
function openList(): void {
  act(() => useUiStore.getState().toggleCard(DOC, "bibcheck"));
  for (const button of screen.queryAllByTestId("show-all")) fireEvent.click(button);
}

function openRow(name: string): HTMLElement {
  const row = screen
    .getAllByTestId("reference-row")
    .find((candidate) => within(candidate).queryByText(name) !== null);
  if (row === undefined) throw new Error(`no row for ${name}`);
  const button = within(row).getAllByRole("button")[0];
  if (button === undefined) throw new Error("the row has no button");
  if (button.getAttribute("aria-expanded") !== "true") fireEvent.click(button);
  return row;
}

describe("everything a check left open", () => {
  it("is asked about from the card, with the result standing until the new one", async () => {
    await submit();
    show();
    await finished();
    const before = verdicts();
    expect(before).toContain("1 could not be checked");
    const score = within(card()).getByLabelText(/out of 100/).textContent;

    fireEvent.click(screen.getByTestId("check-again-all"));
    await waitFor(() => expect(moduleNow()?.again?.state).toBe("running"));

    // The answer to the request has come and the check is running: the score
    // and the counts are the ones that were there.
    expect(verdicts()).toBe(before);
    expect(within(card()).getByLabelText(/out of 100/).textContent).toBe(score);
    expect(screen.getByTestId("checking-again").textContent).toBe("Checking again…");
    expect(screen.getByTestId("check-again-all").getAttribute("aria-disabled")).toBe(
      "true",
    );
    fireEvent.click(screen.getByTestId("check-again-all"));

    await waitFor(() => expect(verdicts()).not.toBe(before));
    expect(verdicts()).not.toContain("could not be checked");
    expect(screen.queryByTestId("check-again-all")).toBeNull();
    expect(screen.getByTestId("checking-again").textContent).toBe("");
    expect(moduleNow()).toMatchObject({ attempt: 2 });
    expect(moduleNow()?.again).toBeUndefined();
    expect(retries).toHaveLength(1);
    expect(retries[0]?.body).toEqual({ docIds: [DOC] });
  });
});

describe("one entry a check left open", () => {
  it("says what was not compared and why, and is asked about alone", async () => {
    await submit();
    show();
    await finished();
    openList();
    const row = openRow("ten");
    expect(within(row).getByTestId("check-again-reason").textContent).toBe(
      "Not compared: volume, pages. Crossref did not answer.",
    );
    const other = openRow("third");
    expect(within(other).getByTestId("check-again-reason").textContent).toBe(
      "Crossref and OpenAlex did not answer.",
    );

    const issue = "marked";
    useJobStore.getState().toggleFixed(DOC, "bibcheck", issue);
    fireEvent.click(within(row).getByTestId("check-again"));
    await waitFor(() => expect(moduleNow()?.again?.state).toBe("running"));
    expect(within(row).getByTestId("check-again").textContent).toBe("Checking again…");
    expect(within(other).getByTestId("check-again").textContent).toBe("Check again");
    expect(within(other).getByTestId("check-again").getAttribute("aria-disabled")).toBe(
      "true",
    );

    await waitFor(() => expect(moduleNow()?.attempt).toBe(2));
    expect(retries[0]?.body).toEqual({ docIds: [DOC], referenceIds: ["ref_10"] });
    // The other open entry is still open, and the card has one left: no button
    // of its own.
    expect(screen.queryByTestId("check-again-all")).toBeNull();
    expect(within(openRow("third")).getByTestId("check-again")).toBeTruthy();
    expect(useJobStore.getState().fixed[`${resultKey(DOC, "bibcheck")}:${issue}`]).toBe(
      true,
    );
  });

  it("stays as it was when the database is still busy", async () => {
    await submit(bibliography("busy3"));
    show();
    await finished();
    openList();
    fireEvent.click(within(openRow("busy3")).getByTestId("check-again"));
    await waitFor(() => expect(moduleNow()?.attempt).toBe(2));
    expect(within(openRow("busy3")).getByTestId("check-again").textContent).toBe(
      "Check again",
    );
  });
});

describe("a tab closed in the middle of a rerun", () => {
  it("comes back to the standing result and finishes the rerun", async () => {
    await submit();
    const first = show();
    await finished();
    const before = verdicts();
    fireEvent.click(screen.getByTestId("check-again-all"));
    await waitFor(() => expect(moduleNow()?.again?.state).toBe("running"));
    const handle = useJobStore.getState().job;
    first.unmount();

    // What the browser keeps: the job as it stood, and the body under the
    // attempt it answered.
    await expect(
      getModuleResult(moduleNow()?.resultRef ?? "", handle?.jobToken ?? ""),
    ).rejects.toMatchObject({ failure: { code: "RESULT_NOT_READY" } });
    const kept: StoredBody = {
      docId: DOC,
      module: "bibcheck",
      ref: moduleNow()?.resultRef ?? "",
      attempt: 1,
      body: {
        module: "bibcheck",
        docId: DOC,
        attempt: 1,
        offsetUnit: "codepoints",
        issues: [],
        artifacts: [],
        references: [
          {
            referenceId: "ref_3",
            position: 3,
            verdict: "unchecked",
            sources: [],
            issueIds: [],
          },
        ],
        texts: [],
      },
    };
    setRestoredBodies([kept]);
    useJobStore.setState({ job: JSON.parse(JSON.stringify(handle)) as typeof handle });

    show();
    expect(screen.getByTestId("checking-again").textContent).toBe("Checking again…");
    expect(verdicts()).toBe("1 reference checked: 1 could not be checked");
    await waitFor(() => expect(moduleNow()?.attempt).toBe(2));
    expect(verdicts()).toContain("10 references checked");
    expect(verdicts()).not.toBe(before);
  });

  it("takes a body kept before attempts were recorded by the attempt it names", () => {
    const body = { attempt: 3 } as StoredBody["body"];
    expect(attemptOf({ docId: DOC, module: "bibcheck", ref: "/r", body })).toBe(3);
  });
});

describe("a tab closed before the answer to the press arrived", () => {
  it("finds the rerun the server had already begun", async () => {
    await submit();
    const first = show();
    await finished();
    const before = verdicts();
    const handle = useJobStore.getState().job;
    first.unmount();

    // The request reached the server and its answer reached nobody: what is kept
    // is a finished check with nothing said about a rerun.
    await retryModule(handle?.jobId ?? "", "bibcheck", handle?.jobToken ?? "", [DOC]);
    expect(moduleNow()?.again).toBeUndefined();
    useJobStore.setState({ job: JSON.parse(JSON.stringify(handle)) as typeof handle });

    show();
    await waitFor(() => expect(moduleNow()?.attempt).toBe(2));
    await waitFor(() => expect(verdicts()).not.toBe(before));
  });

  it("asks once about a job that has nothing new", async () => {
    await submit();
    const first = show();
    await finished();
    const handle = useJobStore.getState().job;
    first.unmount();

    let asked = 0;
    server.events.on("request:start", ({ request }) => {
      if (/\/jobs\/[^/]+$/.test(new URL(request.url).pathname)) asked += 1;
    });
    show();
    await finished();
    await waitFor(() => expect(asked).toBe(1));
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(asked).toBe(1);
    expect(useJobStore.getState().job?.status).toEqual(handle?.status);
  });
});

describe("a request that is refused", () => {
  const refuse = (code: string, params?: Record<string, unknown>) =>
    server.use(
      http.post("*/jobs/:jobId/modules/:moduleId/retry", () =>
        HttpResponse.json(
          { error: { code, requestId: "req", ...(params ? { params } : {}) } },
          { status: 409 },
        ),
      ),
    );

  it("names the number of runs when they are spent, and takes the buttons away", async () => {
    await submit();
    show();
    await finished();
    refuse("RETRY_LIMIT_REACHED", { limit: 10 });
    fireEvent.click(screen.getByTestId("check-again-all"));
    const spent = await screen.findByTestId("check-again-spent");
    expect(spent.textContent).toBe(
      "This check has run 10 times, which is as often as it can.",
    );
    expect(screen.queryByTestId("check-again-all")).toBeNull();
    openList();
    expect(within(openRow("third")).queryByTestId("check-again")).toBeNull();
    // It is written on the check, so a reload finds it.
    expect(moduleNow()?.spent).toEqual({ attempts: 10 });
  });

  it("says that nothing is left when the server says so", async () => {
    await submit();
    show();
    await finished();
    refuse("MODULE_NOT_RETRYABLE");
    fireEvent.click(screen.getByTestId("check-again-all"));
    expect((await screen.findByTestId("check-again-refused")).textContent).toBe(
      "There is nothing left to check again.",
    );
    expect(verdicts()).toContain("1 could not be checked");
  });

  it("shows the run instead when it had already begun", async () => {
    await submit();
    show();
    await finished();
    const { job } = useJobStore.getState();
    // The first request arrived and its answer was lost.
    await retryModule(job?.jobId ?? "", "bibcheck", job?.jobToken ?? "");
    fireEvent.click(screen.getByTestId("check-again-all"));
    await waitFor(() => expect(moduleNow()?.attempt).toBe(2));
    expect(screen.queryByTestId("check-again-refused")).toBeNull();
    expect(verdicts()).not.toContain("could not be checked");
  });

  it("keeps the button when the network is down", async () => {
    await submit();
    show();
    await finished();
    server.use(
      http.post("*/jobs/:jobId/modules/:moduleId/retry", () => HttpResponse.error()),
    );
    fireEvent.click(screen.getByTestId("check-again-all"));
    expect((await screen.findByTestId("check-again-refused")).textContent).toBe(
      messages.errors.codes.NETWORK_FAILED,
    );
    const button = screen.getByTestId("check-again-all");
    expect(button.getAttribute("aria-disabled")).toBe("false");

    server.resetHandlers();
    fireEvent.click(button);
    await waitFor(() => expect(moduleNow()?.attempt).toBe(2));
    expect(screen.queryByTestId("check-again-refused")).toBeNull();
  });

  it("says it on the row the button was pressed on", async () => {
    await submit();
    show();
    await finished();
    openList();
    refuse("MODULE_NOT_RETRYABLE");
    const row = openRow("third");
    fireEvent.click(within(row).getByTestId("check-again"));
    await within(row).findByTestId("check-again-refused");
    expect(screen.getAllByTestId("check-again-refused")).toHaveLength(1);
  });
});

describe("a new result that will not come", () => {
  it("leaves the standing one, says why, and lets the person ask again", async () => {
    await submit();
    show();
    await finished();
    const before = verdicts();
    server.use(
      http.get("*/modules/:moduleId/result", () =>
        HttpResponse.json(scenarios.listVenues.unexpected.body, { status: 500 }),
      ),
    );
    fireEvent.click(screen.getByTestId("check-again-all"));
    await screen.findByTestId("check-again-refused");
    expect(verdicts()).toBe(before);
    expect(moduleNow()).toMatchObject({ attempt: 1 });
    expect(moduleNow()?.again).toBeUndefined();

    // The server has it now, and says there is nothing more to run.
    server.resetHandlers();
    fireEvent.click(screen.getByTestId("check-again-all"));
    await waitFor(() => expect(moduleNow()?.attempt).toBe(2));
    await waitFor(() => expect(verdicts()).not.toBe(before));
  });
});

describe("a job that is gone in the middle of a rerun", () => {
  it("keeps the result and stops saying that it is checking", async () => {
    await submit();
    show();
    await finished();
    const before = verdicts();
    fireEvent.click(screen.getByTestId("check-again-all"));
    await waitFor(() => expect(moduleNow()?.again?.state).toBe("running"));
    server.use(
      http.get("*/jobs/:jobId", () =>
        HttpResponse.json(scenarios.getJob.jobNotFound.body, { status: 404 }),
      ),
    );
    await waitFor(() =>
      expect(screen.getByTestId("checking-again").textContent).toBe(""),
    );
    expect(verdicts()).toBe(before);
  });
});

describe("a failed check", () => {
  it("says why it could not be run again", async () => {
    const status: JobStatus = {
      id: "job-failed",
      createdAt: "2026-12-23T10:00:00Z",
      state: "partial",
      stages: [],
      documents: [
        {
          docId: DOC,
          name: "refs.bib",
          role: "bibliography",
          textSha256: "0",
          cpLength: 1,
          modules: {
            bibcheck: {
              state: "error",
              attempt: 1,
              score: null,
              counts: { critical: 0, warning: 0, info: 0 },
              errorCode: "MODULE_FAILED",
            },
          },
        },
      ],
    };
    useJobStore.getState().setJob({ jobId: status.id, jobToken: "tok", status });
    show();
    fireEvent.click(screen.getByTestId("retry-module"));
    expect((await screen.findByTestId("check-again-refused")).textContent).toBe(
      messages.errors.codes.JOB_NOT_FOUND,
    );
  });
});

describe("Cite that read part of a long text", () => {
  it("names the same numbers on the card and in the window, and reads the rest", async () => {
    await submit(sentences, CITED, "cite");
    show();
    const coverage = await screen.findByTestId("cite-coverage");
    expect(coverage.textContent).toContain("20 of 40 sentences checked for claims");
    fireEvent.click(screen.getByTestId("open-cite"));
    const overlay = await screen.findByTestId("cite-overlay");
    expect(within(overlay).getByTestId("cite-coverage").textContent).toContain(
      "20 of 40 sentences checked for claims",
    );
    const claims = within(overlay).getAllByTestId("cite-claim").length;
    const use = within(overlay).getAllByTestId("cite-use")[0];
    if (use === undefined) throw new Error("no source to accept");
    fireEvent.click(use);

    const rest = within(overlay).getByTestId("cite-check-rest");
    expect(rest.textContent).toBe("Check the remaining 20");
    fireEvent.click(rest);
    await waitFor(() =>
      expect(within(overlay).queryByTestId("cite-coverage")).toBeNull(),
    );
    expect(within(overlay).getAllByTestId("cite-claim")).toHaveLength(claims + 1);
    expect(
      within(overlay).getAllByTestId("cite-use")[0]?.getAttribute("aria-pressed"),
    ).toBe("true");
    expect(retries[0]?.body).toEqual({ docIds: [CITED] });
  });
});
