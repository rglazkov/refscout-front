// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { allMatched } from "@/features/matched/all-matched";
import { celebrate } from "@/features/matched/celebrate";
import { MatchedLine } from "@/features/matched/matched-line";
import { useAllMatched } from "@/features/matched/use-all-matched";
import {
  type BufferItem,
  type CheckedReference,
  type Issue,
  type Job,
  type JobStatus,
  type ModuleResult,
  type ModuleStatus,
  resultKey,
} from "@/lib/domain";

import messages from "../messages/en.json";

vi.mock("@/features/matched/celebrate", () => ({ celebrate: vi.fn() }));

/**
 * The tick says that every reference matches, so what is tested here is mostly
 * what it must not say: one entry left open in any way, and it does not appear.
 */
const DOC = "7d0c5a1e-1111-4a4a-8a8a-000000000001";
const OTHER = "7d0c5a1e-1111-4a4a-8a8a-000000000002";

const reference = (position: number, over: Partial<CheckedReference> = {}) => ({
  referenceId: `ref_${String(position)}`,
  position,
  verdict: "verified",
  sources: [],
  issueIds: [],
  ...over,
});

const issue = (code: string, severity: Issue["severity"] = "warning") =>
  ({ issueId: code, code, severity }) as Issue;

function body(
  over: Partial<ModuleResult> = {},
  references: readonly CheckedReference[] = [1, 2, 3].map((at) => reference(at)),
  docId = DOC,
): ModuleResult {
  return {
    module: "bibcheck",
    docId,
    attempt: 1,
    offsetUnit: "codepoint",
    issues: [],
    artifacts: [],
    texts: [],
    references,
    verification: {
      code: "RS-1",
      checkedAt: "2026-12-25T10:00:00Z",
      total: references.length,
      checked: references.length,
    },
    ...over,
  };
}

const done: ModuleStatus = {
  state: "ok",
  attempt: 1,
  score: 100,
  counts: { critical: 0, warning: 0, info: 0 },
};

function jobOf(
  results: readonly ModuleResult[],
  state: JobStatus["state"] = "finished",
  bibcheck: ModuleStatus = done,
): Job {
  return {
    token: "token",
    results: Object.fromEntries(
      results.map((result) => [resultKey(result.docId, "bibcheck"), result]),
    ),
    status: {
      id: "job-1",
      createdAt: "2026-12-25T10:00:00Z",
      state,
      stages: [],
      documents: results.map(({ docId }) => ({
        docId,
        name: "refs.bib",
        role: "bibliography",
        textSha256: "a".repeat(64),
        cpLength: 10,
        modules: { bibcheck },
      })),
    },
  };
}

/** Three entries, the last of them changed. */
const withLast = (over: Partial<CheckedReference>) =>
  jobOf([body({}, [reference(1), reference(2), reference(3, over)])]);

describe("a check whose every reference matches", () => {
  it("gives the number of them", () => {
    expect(allMatched(jobOf([body()]))).toBe(3);
  });

  it("may offer a DOI for an entry that was verified without one", () => {
    const offer = issue("REFERENCE_DOI_FOUND", "info");
    expect(allMatched(jobOf([body({ issues: [offer] })]))).toBe(3);
  });

  it("adds up the documents when every one of them passes", () => {
    expect(allMatched(jobOf([body(), body({}, undefined, OTHER)]))).toBe(6);
  });

  it("does not count a companion that no check was run on", () => {
    const job = jobOf([body()]);
    const companion = { ...job.status.documents[0], docId: OTHER, modules: {} };
    const documents = [
      ...job.status.documents,
      companion as (typeof job.status.documents)[0],
    ];
    expect(allMatched({ ...job, status: { ...job.status, documents } })).toBe(3);
  });
});

describe("anything left open takes the tick away", () => {
  it.each([
    "mismatch",
    "partial",
    "not-found",
    "retracted",
    "unchecked",
    "unverifiable",
    "a-verdict-of-tomorrow",
  ])("one entry that is %s", (verdict) => {
    expect(allMatched(withLast({ verdict }))).toBeNull();
  });

  it("a field that was not compared", () => {
    expect(allMatched(withLast({ notCompared: ["pages"] }))).toBeNull();
  });

  it.each([
    "MISSING_CITATION",
    "DUPLICATE_KEY",
    "DUPLICATE_REFERENCE",
    "REFERENCES_NOT_ALL_CHECKED",
    "A_CODE_OF_TOMORROW",
  ])("a finding of the check, even an informational one: %s", (code) => {
    expect(allMatched(jobOf([body({ issues: [issue(code, "info")] })]))).toBeNull();
  });

  it("an empty list, no list, and a list of two", () => {
    const { references: _, ...none } = body();
    expect(allMatched(jobOf([body({}, [])]))).toBeNull();
    expect(allMatched(jobOf([none]))).toBeNull();
    expect(allMatched(jobOf([body({}, [reference(1), reference(2)])]))).toBeNull();
  });

  it("a list cut at the limit, an entry not read, and a missing count", () => {
    const stamp = { code: "RS-1", checkedAt: "", total: 4, checked: 3 };
    const { verification: _, ...uncounted } = body();
    expect(allMatched(jobOf([body({ verification: stamp })]))).toBeNull();
    expect(allMatched(jobOf([body({ unreadReferences: [{ position: 4 }] })]))).toBeNull();
    expect(allMatched(jobOf([uncounted]))).toBeNull();
  });

  it.each(["queued", "running", "partial", "failed", "cancelled"] as const)(
    "a job that is %s",
    (state) => {
      expect(allMatched(jobOf([body()], state))).toBeNull();
    },
  );

  it("a check that did not end well, or is running again", () => {
    const again = { state: "running" } as const;
    expect(
      allMatched(jobOf([body()], "finished", { ...done, state: "error" })),
    ).toBeNull();
    expect(
      allMatched(jobOf([body()], "finished", { ...done, state: "skipped" })),
    ).toBeNull();
    expect(allMatched(jobOf([body()], "finished", { ...done, again }))).toBeNull();
  });

  it("a second document that does not pass, or was not checked for references", () => {
    const bad = body(
      {},
      [reference(1), reference(2), reference(3, { verdict: "partial" })],
      OTHER,
    );
    expect(allMatched(jobOf([body(), bad]))).toBeNull();

    const job = jobOf([body(), body({}, undefined, OTHER)]);
    const documents = job.status.documents.map((document) =>
      document.docId === OTHER ? { ...document, modules: { glossary: done } } : document,
    );
    expect(allMatched({ ...job, status: { ...job.status, documents } })).toBeNull();
  });
});

const handle = { jobId: "job-1", jobToken: "token" };
const running = jobOf([body()], "running", { ...done, state: "running" });
const finished = jobOf([body()]);

function Screen({
  job,
  items = [],
}: {
  readonly job: Job | null;
  readonly items?: readonly BufferItem[];
}) {
  const matched = useAllMatched({
    handle: job === null ? null : handle,
    latest: job?.status ?? null,
    job,
    items,
  });
  return (
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <MatchedLine {...matched} />
    </NextIntlClientProvider>
  );
}

function motion(reduced: boolean): void {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduced && query.includes("reduced-motion"),
  }));
}

const line = () => screen.getByRole("status").textContent;
/** Time enough for the celebration to be fetched, had it been asked for. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

describe("the line and the celebration", () => {
  beforeEach(() => {
    vi.mocked(celebrate).mockClear();
    motion(false);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("come when the check that was watched ends, and the celebration once", async () => {
    const { rerender } = render(<Screen job={running} />);
    expect(line()).toBe("");

    rerender(<Screen job={finished} />);
    expect(line()).toBe("All 3 references match the records.");
    await waitFor(() => expect(celebrate).toHaveBeenCalledTimes(1));

    rerender(<Screen job={{ ...finished }} />);
    await settle();
    expect(celebrate).toHaveBeenCalledTimes(1);
  });

  it("do not celebrate again after a reload, and still say it", async () => {
    render(<Screen job={finished} />);
    expect(line()).toBe("All 3 references match the records.");
    await settle();
    expect(celebrate).not.toHaveBeenCalled();
  });

  it("have no animation where motion is reduced", async () => {
    motion(true);
    const { rerender } = render(<Screen job={running} />);
    rerender(<Screen job={finished} />);
    expect(line()).toBe("All 3 references match the records.");
    await settle();
    expect(celebrate).not.toHaveBeenCalled();
  });

  it("go with a new check and with a corrected text", () => {
    const { rerender } = render(<Screen job={finished} />);
    rerender(<Screen job={null} />);
    expect(line()).toBe("");

    const edited = { id: DOC, extract: { sha256: "b".repeat(64) } } as BufferItem;
    rerender(<Screen job={finished} items={[edited]} />);
    expect(line()).toBe("");

    rerender(<Screen job={finished} />);
    expect(line()).toBe("All 3 references match the records.");
  });
});
