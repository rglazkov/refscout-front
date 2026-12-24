import { type DefaultBodyType, type StrictRequest } from "msw";
import { http, HttpResponse } from "msw/http";

import { astralIndex, toCpOffset, toDocOffset } from "@/lib/anchor";
import { asCpOffset, asDocOffset } from "@/lib/domain";
import { publicPath } from "@/lib/public-path";

import { scenarios } from "./handlers.gen";

/**
 * The second data source. Not a development-only version: it is a source that
 * stays in the project for good, and the fast tests and offline work run on it.
 * The application does not know which of the two answered - both go through the
 * same client.
 *
 * Every body here comes from `handlers.gen.ts`, which is generated from the
 * contract, so a mock cannot drift away from what was agreed. What this file
 * adds is the one thing an example cannot express: sequence. A job is created,
 * polled while it runs, and finishes; a key is remembered; a result body is
 * addressed by the document it is about.
 *
 * The ugly cases are here on equal terms with the happy path, because those are
 * the ones screens break on: a module that failed, a job that failed as a whole,
 * a refusal for volume, a reused key, and a read without a job token.
 */
type WireDocument = {
  docId: string;
  name: string;
  role: string;
  checks: string[];
  /** The other documents of the job this one's checks read - its bibliography among them. */
  uses?: string[];
  text: string;
  textSha256: string;
  cpLength: number;
};

type SubmittedJob = {
  readonly jobId: string;
  readonly jobToken: string;
  readonly createdAt: string;
  readonly documents: readonly WireDocument[];
  readonly payload: string;
  polls: number;
  cancelled: boolean;
  /**
   * The checks of this job that have been run more than once, by document and
   * module. It is written into the session with the job, so a reload in the
   * middle of a rerun finds the same rerun.
   */
  reruns?: Record<string, Rerun>;
};

type Rerun = {
  /** The attempt whose result the address serves, once it is not running. */
  attempt: number;
  /** How many polls the run under way has been asked about; absent when none is. */
  polls?: number;
  /** The entries being asked about again; absent for everything left open. */
  asking?: string[];
  /** The entries a source has answered about since the first run. */
  answered: string[];
  /** Every sentence has been read, not only the first of them. */
  readAll: boolean;
  /** When the last run finished. */
  finishedAt?: string;
};

/**
 * How many times each check may run on one document. BibCheck has a button on
 * every entry, so it allows more.
 */
const ATTEMPTS: Readonly<Record<string, number>> = { bibcheck: 10, cite: 3 };
const attemptsOf = (module: string): number => ATTEMPTS[module] ?? 3;

/** How many polls a rerun spends running before its result is there. */
const POLLS_BEFORE_RERUN_DONE = 1;

/** How many sentences Cite reads for claims in one run. */
const SENTENCES_PER_RUN = 20;

const rerunOf = (job: SubmittedJob, docId: string, module: string): Rerun =>
  job.reruns?.[`${docId}:${module}`] ?? { attempt: 1, answered: [], readAll: false };

const isRerunning = (job: SubmittedJob, docId: string, module: string): boolean =>
  rerunOf(job, docId, module).polls !== undefined;

const jobs = new Map<string, SubmittedJob>();
/** One job per idempotency key. The mock is where the second one would appear. */
const byKey = new Map<string, string>();

/** Profiles the list carries besides the contract's own examples. */
const moreVenues = [
  {
    venueId: "neurips-2026",
    name: "NeurIPS 2026",
    pageLimit: 9,
    checkedAt: "2026-11-30",
    adds: ["neurips-checklist" as const],
  },
  {
    venueId: "ieee-icc-2027",
    name: "IEEE ICC 2027",
    pageLimit: 6,
    checkedAt: "2026-12-04",
  },
  { venueId: "acl-2027", name: "ACL 2027", pageLimit: 8, checkedAt: "2026-12-10" },
  { venueId: "icml-2027", name: "ICML 2027", pageLimit: 8, checkedAt: "2026-12-02" },
  {
    venueId: "prl",
    name: "Physical Review Letters",
    pageLimit: 4,
    checkedAt: "2026-10-21",
  },
  { venueId: "chi-2027", name: "CHI 2027", checkedAt: "2026-12-08" },
];

function loadSessionState(): void {
  if (typeof window === "undefined" || typeof window.sessionStorage === "undefined")
    return;
  try {
    const rawJobs = window.sessionStorage.getItem("refscout_mock_jobs");
    if (rawJobs) {
      const entries = JSON.parse(rawJobs) as [string, SubmittedJob][];
      for (const [id, job] of entries) {
        if (!jobs.has(id)) jobs.set(id, job);
      }
    }
    const rawKeys = window.sessionStorage.getItem("refscout_mock_byKey");
    if (rawKeys) {
      const entries = JSON.parse(rawKeys) as [string, string][];
      for (const [k, v] of entries) {
        if (!byKey.has(k)) byKey.set(k, v);
      }
    }
  } catch {
    // Ignore storage parse errors
  }
}

function saveSessionState(): void {
  if (typeof window === "undefined" || typeof window.sessionStorage === "undefined")
    return;
  try {
    window.sessionStorage.setItem(
      "refscout_mock_jobs",
      JSON.stringify([...jobs.entries()]),
    );
    window.sessionStorage.setItem(
      "refscout_mock_byKey",
      JSON.stringify([...byKey.entries()]),
    );
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Which of the contract's four answers about access this session is living in.
 * It is one value rather than a pile of flags because it is one situation: an
 * anonymous visitor, a registered account with the trial run unspent, an open
 * paid period, and a period that has ended.
 */
export type AccessScenario = "anonymous" | "trial" | "paid" | "periodEnded";

let scenario: AccessScenario = "paid";

export function setAccessScenario(next: AccessScenario): void {
  scenario = next;
}

/**
 * Every batch of events this session delivered. It is kept because the one
 * claim worth making about telemetry cannot be checked at the call site: that
 * nothing of a document reaches the wire. A test runs a manuscript through the
 * product and then reads what actually left here.
 */
const telemetry: unknown[] = [];

export function deliveredEvents(): readonly unknown[] {
  return [...telemetry];
}

/** For the tests: nothing carries over from one scenario to the next. */
export function resetMockServer(): void {
  jobs.clear();
  byKey.clear();
  telemetry.length = 0;
  scenario = "paid";
  if (typeof window !== "undefined" && typeof window.sessionStorage !== "undefined") {
    try {
      window.sessionStorage.removeItem("refscout_mock_jobs");
      window.sessionStorage.removeItem("refscout_mock_byKey");
    } catch {
      // Ignore
    }
  }
}

const entitlementsOf = () => scenarios.getEntitlements[scenario].body;

/**
 * Whether this module may run for the principal as things stand. It is the same
 * field the interface draws its lock from, and it is read here as well because
 * the interface is a hint and this is the decision: a lock removed by editing
 * the store in a browser changes nothing about the answer given here.
 */
function allowed(module: string): boolean {
  const modules = entitlementsOf().modules as Record<string, { allowed: boolean }>;
  return modules[module]?.allowed !== false;
}

/** How many polls a job spends running before it finishes. */
const POLLS_BEFORE_DONE = 1;

const FINISHED = scenarios.getJob.finished.body;
const PARTIAL = scenarios.getJob.partial.body;
/**
 * One body per module, each the contract's own. Lending one module's body to
 * another is how a mock starts telling a lie the product then wears: PreSubmit
 * borrowing BibCheck's body borrowed its artifact too, and a checklist was
 * offered - and saved - as a `.bib`.
 */
const RESULTS = {
  bibcheck: scenarios.getModuleResult.bibcheck.body,
  presubmit: scenarios.getModuleResult.presubmit.body,
  glossary: scenarios.getModuleResult.glossary.body,
  cite: scenarios.getModuleResult.cite.body,
} as const;

type ModuleStatus = Record<string, unknown>;

/**
 * A module status, taken from the contract's own example and re-pointed at the
 * document actually submitted. The shape stays the contract's; only the
 * identifiers become the ones this job is about.
 */
function statusFor(
  job: SubmittedJob,
  document: WireDocument,
  module: string,
): ModuleStatus {
  const template =
    (FINISHED.documents[0]?.modules as Record<string, ModuleStatus> | undefined)?.[
      module
    ] ??
    (FINISHED.documents[1]?.modules as Record<string, ModuleStatus> | undefined)?.[
      module
    ] ??
    // Glossary appears in the contract only as a skipped module, which is
    // exactly the verdict worth showing when nothing asked for it.
    (PARTIAL.documents[0]?.modules as Record<string, ModuleStatus> | undefined)
      ?.glossary ??
    {};

  return {
    ...template,
    /*
     * Counted from the body this same path will serve, not copied from the
     * example beside it.
     *
     * The two are separate examples in the contract and they disagree - one
     * module declares two warnings in the status and answers with a critical
     * and a warning in its body. A real server has no such freedom, and a mock
     * that keeps the freedom teaches the product's own screens to contradict
     * each other: the summary under a document's name shows what was declared,
     * the cards under it list what arrived, and whoever is looking at both is
     * being shown a defect that exists only in our fixtures. Derived here, the
     * two cannot drift apart again.
     */
    counts: countsOf(job, document.docId, module),
    attempt: rerunOf(job, document.docId, module).attempt,
    resultRef: `/jobs/${job.jobId}/documents/${document.docId}/modules/${module}/result${attemptQuery(
      rerunOf(job, document.docId, module).attempt,
    )}`,
  };
}

/** The first run's result has the plain address, and each later one its own. */
const attemptQuery = (attempt: number): string =>
  attempt === 1 ? "" : `?attempt=${String(attempt)}`;

/** Something in this job is being run again, though the job itself has finished. */
function rerunning(job: SubmittedJob): boolean {
  return Object.values(job.reruns ?? {}).some((rerun) => rerun.polls !== undefined);
}

/**
 * One poll has passed over every rerun of the job. A run that has been asked
 * about often enough finishes: the sources that did not answer the first time
 * have answered now, and the rest of the sentences has been read.
 *
 * An entry whose key begins with `busy` stays as it was, because a source that
 * is still busy is an ordinary answer too.
 */
function advanceReruns(job: SubmittedJob): void {
  for (const [key, rerun] of Object.entries(job.reruns ?? {})) {
    if (rerun.polls === undefined) continue;
    if (rerun.polls < POLLS_BEFORE_RERUN_DONE) {
      rerun.polls += 1;
      continue;
    }
    const [docId = "", module = ""] = key.split(":");
    const open = openReferences(job, docId, module);
    const settled = open
      .filter((entry) => rerun.asking?.includes(entry.id) ?? true)
      .filter((entry) => !entry.key.toLowerCase().startsWith("busy"))
      .map((entry) => entry.id);
    rerun.answered.push(...settled);
    rerun.readAll = true;
    rerun.attempt += 1;
    rerun.finishedAt = new Date().toISOString();
    delete rerun.polls;
    delete rerun.asking;
  }
}

/** The entries of a finished BibCheck that a source left open. */
function openReferences(
  job: SubmittedJob,
  docId: string,
  module: string,
): { id: string; key: string }[] {
  const sent = job.documents.find((document) => document.docId === docId);
  if (module !== "bibcheck" || sent === undefined) return [];
  return checkedReferences(job, sent, [])
    .references.filter(
      (entry) => entry.verdict === "unchecked" || entry.notCompared !== undefined,
    )
    .map((entry) => ({ id: String(entry.referenceId), key: String(entry.key) }));
}

/**
 * How many of a document's sentences were read for claims. A sentence is
 * whatever ends in a full stop, which is enough for a count that follows the
 * manuscript: a short text is read whole and a long one in more than one run.
 */
function claimsOf(
  job: SubmittedJob,
  document: WireDocument,
): { checked: number; total: number } {
  const total = [...document.text.matchAll(/[^.!?]+[.!?]+(?=\s|$)/g)].length;
  const { readAll } = rerunOf(job, document.docId, "cite");
  return { checked: readAll ? total : Math.min(total, SENTENCES_PER_RUN), total };
}

/** What the body this path serves for the module holds, by severity. */
function countsOf(
  job: SubmittedJob,
  docId: string,
  module: string,
): Record<string, number> {
  const body = resultBody(job, docId, module);
  const counts: Record<string, number> = { critical: 0, warning: 0, info: 0 };
  for (const issue of body.issues)
    counts[issue.severity] = (counts[issue.severity] ?? 0) + 1;
  return counts;
}

function statusBody(job: SubmittedJob, running: boolean) {
  return {
    id: job.jobId,
    createdAt: job.createdAt,
    state: job.cancelled
      ? "cancelled"
      : running || rerunning(job)
        ? "running"
        : "finished",
    ...(running || rerunning(job) ? { pollAfterMs: 0 } : {}),
    stages: [
      {
        id: "accepted",
        labelKey: "stage.accepted",
        labelParams: {
          documents: job.documents.length,
          characters: job.documents.reduce((sum, document) => sum + document.cpLength, 0),
        },
        state: "done",
        startedAt: job.createdAt,
        finishedAt: job.createdAt,
      },
      ...job.documents.flatMap((document) =>
        document.checks.map((module) => ({
          id: `${module}:${document.docId}`,
          labelKey: `stage.${module}`,
          docId: document.docId,
          state: running || isRerunning(job, document.docId, module) ? "running" : "done",
          startedAt: job.createdAt,
          ...(running || isRerunning(job, document.docId, module)
            ? {}
            : { finishedAt: job.createdAt }),
        })),
      ),
    ],
    documents: job.documents.map((document) => ({
      docId: document.docId,
      name: document.name,
      role: document.role,
      textSha256: document.textSha256,
      cpLength: document.cpLength,
      modules: Object.fromEntries(
        document.checks.map((module) => [
          module,
          running || isRerunning(job, document.docId, module)
            ? {
                state: "running",
                attempt: running ? 1 : rerunOf(job, document.docId, module).attempt + 1,
                score: null,
                counts: { critical: 0, warning: 0, info: 0 },
              }
            : statusFor(job, document, module),
        ]),
      ),
    })),
  };
}

/**
 * The result body of the contract, re-pointed at the document it is about.
 *
 * `texts` is the part that cannot be borrowed from an example. It is the
 * server's own recount of the text it received, and the client compares it with
 * what it sent to decide whether the offsets in the body describe the document
 * on screen at all. An example's hash belongs to the example's manuscript, so a
 * mock that served it would tell every client in every session that its
 * findings were counted over somebody else's text - and the product would
 * always be in the state it is supposed to reach only when something is wrong.
 */
function resultBody(job: SubmittedJob, docId: string, module: string) {
  const template = RESULTS[module as keyof typeof RESULTS] ?? RESULTS.bibcheck;
  const sent = job.documents.find((document) => document.docId === docId);
  const text = sent?.text ?? "";
  let taken = 0;
  const checked =
    module === "bibcheck" && sent !== undefined
      ? checkedReferences(job, sent, template.issues)
      : null;
  const {
    verification: _verification,
    unreadReferences: _unread,
    citations: _citations,
    claims: _claims,
    ...rest
  } = template as typeof template & {
    verification?: unknown;
    unreadReferences?: unknown;
    citations?: unknown;
    claims?: unknown;
  };
  const rerun = rerunOf(job, docId, module);
  const claims =
    module === "cite" && sent !== undefined ? claimsOf(job, sent) : undefined;
  // Reading the rest of a long text finds one more claim in it, after the ones
  // that were already found.
  const foundLater =
    claims !== undefined && rerun.readAll && claims.total > SENTENCES_PER_RUN
      ? template.issues
          .slice(0, 1)
          .map((issue) => ({ ...issue, issueId: `${issue.issueId}_rest` }))
      : [];
  return {
    ...rest,
    ...(checked === null || checked.references.length === 0
      ? {}
      : {
          verification: verificationOf(
            // A result that has changed is a new receipt, with a code of its own.
            receiptCodeOf(
              job.jobId,
              rerun.attempt === 1 ? docId : `${docId}:${String(rerun.attempt)}`,
            ),
            rerun.finishedAt ?? job.createdAt,
            checked.references,
            checked.unread.length,
          ),
        }),
    ...(checked === null || checked.unread.length === 0
      ? {}
      : { unreadReferences: checked.unread }),
    ...(claims === undefined ? {} : { claims }),
    module,
    docId,
    attempt: rerun.attempt,
    texts: [
      {
        docId,
        textSha256: sent?.textSha256 ?? template.texts[0]?.textSha256,
        cpLength: sent?.cpLength ?? template.texts[0]?.cpLength,
      },
      ...(checked?.texts ?? []),
    ],
    issues: [
      ...[...template.issues, ...foundLater].map((issue) => ({
        ...issue,
        anchors: issue.anchors.map((anchor) => {
          const pointed = repoint(anchor, text, taken);
          if (pointed !== anchor) taken += 1;
          return "docId" in pointed ? { ...pointed, docId } : pointed;
        }),
      })),
      ...(module === "bibcheck" && sent !== undefined ? missingCitations(job, sent) : []),
    ],
  };
}

/**
 * Every citation in the text whose key no entry of the attached bibliography
 * carries - which is what BibCheck reports once it has a bibliography to hold
 * the text against. It is worked out from the text rather than taken from an
 * example, because it is the one finding whose number follows the manuscript:
 * a dissertation that cites a thousand works without their entries is a
 * thousand findings, and that is the size of answer the results screen has to
 * stand up to.
 *
 * One finding per citation, with its place over the citation itself.
 */
function missingCitations(job: SubmittedJob, sent: WireDocument): WireIssue[] {
  const bibliographies = job.documents.filter((document) =>
    (sent.uses ?? []).includes(document.docId),
  );
  if (bibliographies.length === 0) return [];
  const known = new Set(
    bibliographies.flatMap((document) =>
      [...document.text.matchAll(/@[ \t]*[A-Za-z]+[ \t\r\n]*\{([^,{}\s]+)[,}]/g)].map(
        (entry) => entry[1] ?? "",
      ),
    ),
  );

  const text = sent.text;
  const astral = astralIndex(text);
  const cpLength = text.length - (astral?.length ?? 0);
  const issues: WireIssue[] = [];
  for (const citation of text.matchAll(/\\cite[a-zA-Z]*\*?(?:\[[^\]]*\])*\{([^}]*)\}/g)) {
    const keys = (citation[1] ?? "").split(",").map((key) => key.trim());
    if (keys.every((key) => key === "" || known.has(key))) continue;
    const from = citation.index;
    const to = from + citation[0].length;
    const cpFrom = toCpOffset(astral, asDocOffset(from));
    const cpTo = toCpOffset(astral, asDocOffset(to));
    const prefixFrom = toDocOffset(astral, asCpOffset(Math.max(0, cpFrom - 64)));
    const suffixTo = toDocOffset(astral, asCpOffset(Math.min(cpLength, cpTo + 64)));
    for (const key of keys) {
      if (key === "" || known.has(key)) continue;
      issues.push({
        issueId: `missing_citation_${issues.length + 1}`,
        code: "MISSING_CITATION",
        severity: "critical",
        titleKey: "bibcheck.missing_citation",
        params: { key },
        anchors: [
          {
            kind: "range",
            docId: sent.docId,
            from: cpFrom,
            to: cpTo,
            quote: text.slice(from, to),
            prefix: text.slice(prefixFrom, from),
            suffix: text.slice(to, suffixTo),
          },
        ],
      });
    }
  }
  return issues;
}

/** The keys of the entries a BibTeX text holds, in the order it holds them. */
function entryKeys(text: string): string[] {
  return [...text.matchAll(/@[ \t]*[A-Za-z]+[ \t\r\n]*\{([^,{}\s]+)[,}]/g)].map(
    (entry) => entry[1] ?? "",
  );
}

/**
 * Every entry of the bibliography BibCheck read, each with what the sources
 * said about it - which is what the module reports on every entry, not only on
 * the ones with something wrong. The verdicts follow a fixed pattern over the
 * entries, so the results show every kind of row: the first entry retracted, the
 * second found nowhere, the third not settled, every other one verified. An entry
 * a source has answered about since is verified as well.
 *
 * An entry with no citation key, `@misc{,`, is one the check could not read: it
 * takes a place in the bibliography and no row among the entries checked.
 *
 * The bibliography is the document itself when it holds entries, and otherwise
 * the bibliographies it was sent with.
 */
function checkedReferences(
  job: SubmittedJob,
  sent: WireDocument,
  findings: readonly {
    readonly issueId: string;
    readonly code: string;
    readonly anchors: readonly unknown[];
  }[],
): {
  references: Record<string, unknown>[];
  unread: { position: number }[];
  texts: { docId: string; textSha256: string; cpLength: number }[];
} {
  const { answered } = rerunOf(job, sent.docId, "bibcheck");
  const own = entryKeys(sent.text);
  const sources =
    own.length > 0
      ? [sent]
      : job.documents.filter((document) => (sent.uses ?? []).includes(document.docId));
  const references: Record<string, unknown>[] = [];
  for (const document of sources) {
    const titles = entryTitles(document.text);
    for (const key of entryKeys(document.text)) {
      if (key === "") continue;
      const at = references.length;
      const doi = `10.5555/${key.toLowerCase()}`;
      const referenceId = `ref_${at + 1}`;
      const title = titles.get(key);
      const settled = answered.includes(referenceId);
      // The first three entries come out the three ways a bibliography most
      // often fails; further on, every other verdict appears once, so a long
      // bibliography shows each of them on the card.
      const verdict =
        at === 0
          ? "retracted"
          : at === 1
            ? "not-found"
            : at === 2 && !settled
              ? "unchecked"
              : at === 5 || (at === 9 && !settled)
                ? "partial"
                : at === 6 || at === 8
                  ? "mismatch"
                  : at === 7
                    ? "unverifiable"
                    : "verified";
      /*
       * The findings about this entry, as the server links them: the retracted
       * entry of the example is the one the example's retraction finding is
       * about, and any finding anchored on the entry's key is about it too. An
       * entry with a finding is read in that finding's row, never twice.
       */
      const issueIds = findings
        .filter(
          (finding) =>
            (verdict === "retracted" && finding.code === "RETRACTED_ENTRY") ||
            finding.anchors.some(
              (anchor) =>
                typeof anchor === "object" &&
                anchor !== null &&
                "bibkey" in anchor &&
                anchor.bibkey === key,
            ),
        )
        .map((finding) => finding.issueId);
      references.push({
        referenceId,
        position: at + 1,
        anchor: { kind: "bibkey", docId: document.docId, bibkey: key },
        key,
        ...(title === undefined ? {} : { title }),
        verdict,
        issueIds,
        // The second mismatch is the expected kind: a preprint a year early.
        ...(at === 8
          ? {
              note: {
                key: "bibcheck.note.preprint_year",
                params: { citedYear: 2016, preprintYear: 2015, venue: "CVPR" },
              },
            }
          : {}),
        // Found, and one of the two databases answered with half a record.
        ...(at === 9 && !settled ? { notCompared: ["volume", "pages"] } : {}),
        ...(verdict === "retracted" || verdict === "verified" || verdict === "mismatch"
          ? { doi }
          : {}),
        sources:
          verdict === "not-found" || verdict === "unverifiable"
            ? [
                { source: "crossref", status: "not-found" },
                { source: "openalex", status: "not-found" },
              ]
            : verdict === "unchecked"
              ? [
                  { source: "crossref", status: "failed" },
                  { source: "openalex", status: "failed" },
                ]
              : at === 9 && !settled
                ? [
                    { source: "crossref", status: "failed" },
                    {
                      source: "openalex",
                      status: "found",
                      url: `https://openalex.org/works/doi:${doi}`,
                    },
                  ]
                : [
                    {
                      source: "crossref",
                      status: "found",
                      url: `https://doi.org/${doi}`,
                    },
                    ...(at % 4 === 0
                      ? [
                          {
                            source: "openalex",
                            status: "found",
                            url: `https://openalex.org/works/doi:${doi}`,
                          },
                        ]
                      : []),
                  ],
        ...(verdict === "verified" && at % 5 === 0
          ? { openAccessUrl: `https://arxiv.org/abs/${key}` }
          : {}),
      });
    }
  }
  const texts = sources
    .filter((document) => document.docId !== sent.docId)
    .map((document) => ({
      docId: document.docId,
      textSha256: document.textSha256,
      cpLength: document.cpLength,
    }));
  const unread = sources.flatMap((document) =>
    [...document.text.matchAll(/@[ \t]*[A-Za-z]+[ \t\r\n]*\{[ \t]*,/g)].map(
      (_entry, index) => ({ position: references.length + index + 1 }),
    ),
  );
  return { references, unread, texts };
}

/** The title each entry of a BibTeX text gives itself, by its key. */
function entryTitles(text: string): ReadonlyMap<string, string> {
  const titles = new Map<string, string>();
  for (const entry of text.split(/(?=@[ \t]*[A-Za-z]+[ \t\r\n]*\{)/)) {
    const key = /^@[ \t]*[A-Za-z]+[ \t\r\n]*\{([^,{}\s]+)[,}]/.exec(entry)?.[1];
    const title = /\btitle\s*=\s*[{"]+([^{}"]+)/i.exec(entry)?.[1]?.trim();
    if (key !== undefined && title !== undefined && title !== "") titles.set(key, title);
  }
  return titles;
}

/** A short code for the check, the shape the server issues, the same on every poll. */
function receiptCodeOf(jobId: string, docId: string): string {
  let hash = 0;
  for (const character of `${jobId}:${docId}`) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  const digits = hash.toString(36).toUpperCase().padStart(8, "0").slice(-8);
  return `RS-${digits.slice(0, 4)}-${digits.slice(4)}`;
}

/**
 * The record of a check as the server sends it: the rows, the code, and the
 * signed address a receipt's QR code carries. The mock signs with a hash of its
 * own, which is enough for the confirmation page to tell an intact token from
 * an altered one; the address leads to this site's own page, so a receipt
 * downloaded from the mock can be scanned and confirmed against the mock.
 */
function verificationOf(
  code: string,
  checkedAt: string,
  records: readonly Record<string, unknown>[],
  unread: number,
): Record<string, unknown> {
  const counts: Record<string, number> = {};
  for (const record of records) {
    const verdict = String(record.verdict);
    counts[verdict] = (counts[verdict] ?? 0) + 1;
  }
  const token = signToken({
    c: counts,
    id: code,
    n: records.length,
    t: checkedAt,
    ...(unread === 0 ? {} : { u: unread }),
  });
  const verifyUrl =
    typeof window === "undefined"
      ? `https://refscout.app/check-report.html#s=${token}`
      : `${new URL(publicPath("/check-report/"), window.location.origin).href}#s=${token}`;
  return {
    code,
    checkedAt,
    total: records.length + unread,
    checked: records.length,
    verifyUrl,
    records,
  };
}

/** The payload as base64url, a dot, and the mock's signature over it. */
function signToken(payload: Record<string, unknown>): string {
  const body = base64Url(JSON.stringify(payload));
  return `${body}.${signatureOf(body)}`;
}

function signatureOf(body: string): string {
  let hash = 0x811c9dc5;
  for (const character of `refscout-mock:${body}`) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function base64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): string {
  const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

/**
 * What a token states, as the server answers the confirmation page: genuine
 * when the mock's own signature holds, changed when the payload was altered
 * after signing, and no signature when the token is not one of ours at all.
 */
function checkSummaryOf(token: string): Record<string, unknown> {
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return { status: "no_signature" };
  const body = token.slice(0, dot);
  if (signatureOf(body) !== token.slice(dot + 1)) return { status: "changed" };
  try {
    const payload = JSON.parse(fromBase64Url(body)) as {
      c: Record<string, number>;
      id: string;
      n: number;
      t: string;
      u?: number;
    };
    return {
      status: "genuine",
      code: payload.id,
      checkedAt: payload.t,
      total: payload.n,
      counts: payload.c,
      ...(payload.u === undefined ? {} : { notChecked: payload.u }),
    };
  } catch {
    return { status: "no_signature" };
  }
}

type WireIssue = {
  issueId: string;
  code: string;
  severity: string;
  titleKey: string;
  params: Record<string, string>;
  anchors: WireAnchor[];
};

type WireAnchor = Record<string, unknown> & { kind: string };

/**
 * Where a place actually is in the text that was submitted.
 *
 * A module's answer is about the manuscript it was given, and an example in the
 * contract is about the example's manuscript: its offsets fall somewhere in the
 * middle of a word of somebody else's document, or past the end of it. Left as
 * they are, every highlight in the product would be one the resolver refuses,
 * and the one state a stand-in must not put the product permanently into is the
 * state it is supposed to reach only when something is wrong.
 *
 * So the wording of the finding stays the contract's and its coordinates become
 * this document's: a fragment is picked from the text, and the quote and the
 * neighbouring context are cut from it on the same rule the contract states -
 * sixty-four code points either side, verbatim, meeting the fragment exactly.
 * What comes out is an answer of the shape a real module sends about a real
 * manuscript.
 */
function repoint(anchor: WireAnchor, text: string, taken: number): WireAnchor {
  if (text === "") return anchor;
  if (anchor.kind === "bibkey") {
    const key = /@[ \t]*[A-Za-z]+[ \t\r\n]*\{([^,{}\s]+)[,}]/.exec(text)?.[1];
    return key === undefined ? anchor : { ...anchor, bibkey: key };
  }
  if (anchor.kind !== "range" && anchor.kind !== "quote" && anchor.kind !== "point") {
    return anchor;
  }

  const span = fragment(text, taken);
  if (span === null) return anchor;

  const astral = astralIndex(text);
  const cpLength = text.length - (astral?.length ?? 0);
  const cpFrom = toCpOffset(astral, asDocOffset(span.from));
  const cpTo = toCpOffset(astral, asDocOffset(span.to));
  const prefixFrom = toDocOffset(astral, asCpOffset(Math.max(0, cpFrom - 64)));
  const suffixTo = toDocOffset(astral, asCpOffset(Math.min(cpLength, cpTo + 64)));
  const context = {
    prefix: text.slice(prefixFrom, span.from),
    suffix: text.slice(span.to, suffixTo),
  };

  if (anchor.kind === "point") return { ...anchor, at: cpFrom, ...context };
  const quote = text.slice(span.from, span.to);
  if (anchor.kind === "quote") return { ...anchor, quote, ...context };
  return { ...anchor, from: cpFrom, to: cpTo, quote, ...context };
}

/**
 * A run of the text worth pointing at: a stretch of words long enough to be
 * looked up, taken from a different part of the document for each place, so
 * that the findings of one answer do not all land on the same paragraph.
 */
function fragment(text: string, taken: number): { from: number; to: number } | null {
  const words = [...text.matchAll(/\S+/g)];
  if (words.length === 0) return null;
  const first = words[(taken * 11 + 3) % words.length];
  if (first === undefined) return null;
  const from = first.index;
  const end = Math.min(text.length, from + 40);
  // Ended on a word boundary, so the fragment reads as a fragment of the text
  // rather than as a slice through the middle of a word.
  const boundary = text.lastIndexOf(" ", end);
  return { from, to: boundary > from ? boundary : end };
}

function refusal(status: number, body: object) {
  return HttpResponse.json(body, { status, headers: { "X-Request-Id": "req_mock" } });
}

function tokenOf(request: StrictRequest<DefaultBodyType>): string {
  return request.headers.get("X-Job-Token") ?? "";
}

/**
 * The body of a submission, inflated when it arrived compressed. A real
 * submission is tens of megabytes of text and the client gzips it, so a mock
 * that only knew how to read plain JSON would be a second source that answers
 * everything except the request the product actually makes - and it would fail
 * on exactly the documents worth testing with.
 *
 * The bytes are taken whole rather than piped out of `request.body`, because
 * that stream is not a thing every engine has: where it is missing the getter
 * answers `null`, the pipe silently produces nothing, and what reaches the
 * parser is an empty string. That is not a visible failure of the mock - it is
 * the product answering "something on the server went wrong" for every
 * submission above the compression threshold, which is every submission that
 * carries a real manuscript or more than one document.
 */
async function submittedBody(
  request: StrictRequest<DefaultBodyType>,
): Promise<{ documents: WireDocument[] }> {
  if (request.headers.get("Content-Encoding") !== "gzip") {
    return (await request.json()) as { documents: WireDocument[] };
  }

  const packed = await request.arrayBuffer();
  const inflated = new Blob([packed])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  const text = await new Response(inflated).text();
  return JSON.parse(text) as { documents: WireDocument[] };
}

/**
 * Where the browser is sent to pay, under this data source.
 *
 * The contract's example names an address on the payment provider's own domain,
 * and that address exists for the provider and for nobody else: under the mock
 * the button led out of the site to a host the browser cannot resolve, and the
 * journey - the warning about the buffer, the departure, the way back - ended
 * at a browser error page. The stand-in is a page of ours that says what it is,
 * so the whole errand can be walked. The wire shape does not move: the field is
 * still one absolute address the browser leaves for.
 *
 * Outside a browser - the tests that run this file under Node - there is no
 * origin to build such an address from, and the example's own value is what the
 * schema is checked against anyway.
 */
function billingUrl(fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const url = new URL(publicPath("/mock-billing.html"), window.location.origin);
  // The way back. The page follows it only if it is on this origin.
  url.searchParams.set("return", window.location.href);
  return url.href;
}

export const handlers = [
  http.post("*/jobs", async ({ request }) => {
    const key = request.headers.get("Idempotency-Key") ?? "";
    const body = await submittedBody(request);
    const payload = JSON.stringify(body);

    /*
     * Rights are checked before any module starts, so there is no such thing as
     * a partial run: a submission asking for a check this principal may not
     * have is refused whole, and the buffer on the other side is untouched.
     *
     * This is also the answer to a client that has been edited. Locks in the
     * interface are drawn from the same fields, but they are a hint - clearing
     * a store or calling the API directly removes them, and removes nothing
     * here.
     */
    const asked = body.documents.flatMap((document) => document.checks);
    if (asked.some((module) => !allowed(module))) {
      return refusal(
        scenario === "anonymous" ? 401 : 402,
        scenario === "anonymous"
          ? scenarios.submitJob.authRequired.body
          : scenarios.submitJob.accessClosed.body,
      );
    }

    loadSessionState();
    const known = byKey.get(key);
    if (known !== undefined) {
      const job = jobs.get(known);
      // The same key with a different body is not a scenario but a broken
      // invariant, and it is answered loudly rather than with the old job. A
      // client that quietly got the old job back would be showing an analysis
      // of a version of the manuscript the person no longer has.
      if (job !== undefined && job.payload !== payload) {
        return refusal(422, scenarios.submitJob.keyReuse.body);
      }
      return HttpResponse.json(
        { ...scenarios.submitJob.accepted.body, jobId: known, jobToken: job?.jobToken },
        { status: 200 },
      );
    }

    const jobId = crypto.randomUUID();
    const job: SubmittedJob = {
      jobId,
      jobToken: `tok_${jobId}`,
      createdAt: new Date().toISOString(),
      documents: body.documents.map((document) => ({
        docId: document.docId,
        name: document.name,
        role: document.role,
        checks: document.checks,
        ...(document.uses === undefined ? {} : { uses: document.uses }),
        text: document.text,
        textSha256: document.textSha256,
        cpLength: document.cpLength,
      })),
      payload,
      polls: 0,
      cancelled: false,
    };
    jobs.set(jobId, job);
    if (key !== "") byKey.set(key, jobId);
    saveSessionState();

    return HttpResponse.json(
      {
        ...scenarios.submitJob.accepted.body,
        jobId,
        jobToken: job.jobToken,
        createdAt: job.createdAt,
      },
      { status: 202, headers: { "X-Request-Id": "req_mock" } },
    );
  }),

  http.get("*/jobs/:jobId", ({ params, request }) => {
    loadSessionState();
    const job = jobs.get(String(params.jobId));
    // An unknown job, an erased job and a valid job read without its token are
    // one and the same answer.
    if (job === undefined || tokenOf(request) !== job.jobToken) {
      return refusal(404, scenarios.getJob.jobNotFound.body);
    }
    const running = !job.cancelled && job.polls < POLLS_BEFORE_DONE;
    job.polls += 1;
    advanceReruns(job);
    saveSessionState();
    return HttpResponse.json(statusBody(job, running), {
      headers: { "X-Request-Id": "req_mock" },
    });
  }),

  http.delete("*/jobs/:jobId", ({ params, request }) => {
    loadSessionState();
    const job = jobs.get(String(params.jobId));
    if (job === undefined || tokenOf(request) !== job.jobToken) {
      return refusal(404, scenarios.getJob.jobNotFound.body);
    }
    job.cancelled = true;
    saveSessionState();
    return HttpResponse.json(statusBody(job, false), { status: 202 });
  }),

  http.get(
    "*/jobs/:jobId/documents/:docId/modules/:moduleId/result",
    ({ params, request }) => {
      loadSessionState();
      const job = jobs.get(String(params.jobId));
      if (job === undefined || tokenOf(request) !== job.jobToken) {
        return refusal(404, scenarios.getJob.jobNotFound.body);
      }
      const { attempt, polls } = rerunOf(
        job,
        String(params.docId),
        String(params.moduleId),
      );
      if (polls !== undefined) {
        return refusal(409, scenarios.getModuleResult.resultNotReady.body);
      }
      const asked = Number(new URL(request.url).searchParams.get("attempt") ?? "1");
      if (asked !== attempt) {
        return refusal(410, scenarios.getModuleResult.resultSuperseded.body);
      }
      return HttpResponse.json(
        resultBody(job, String(params.docId), String(params.moduleId)),
        {
          // The body is fetched once per attempt and held by the client; the
          // header is the contract's, and it is here because a mock that
          // answers differently from the stand is a mock that hides a bug.
          headers: { "X-Request-Id": "req_mock", "Cache-Control": "no-store" },
        },
      );
    },
  ),

  /*
   * A check run again over what it left open. Three answers besides the run
   * itself: nothing is open, the run is already on, and the attempts are spent.
   */
  http.post("*/jobs/:jobId/modules/:moduleId/retry", async ({ params, request }) => {
    loadSessionState();
    const job = jobs.get(String(params.jobId));
    if (job === undefined || tokenOf(request) !== job.jobToken) {
      return refusal(404, scenarios.getJob.jobNotFound.body);
    }
    const check = String(params.moduleId);
    const body = (await request.json()) as {
      docIds?: string[];
      referenceIds?: string[];
    };
    const targets = job.documents.filter(
      (document) =>
        document.checks.includes(check) &&
        (body.docIds?.includes(document.docId) ?? true),
    );
    const startable = targets.filter((document) => {
      if (isRerunning(job, document.docId, check)) return false;
      if (check === "cite") {
        const { checked, total } = claimsOf(job, document);
        return checked < total;
      }
      const open = openReferences(job, document.docId, check);
      return open.some((entry) => body.referenceIds?.includes(entry.id) ?? true);
    });
    if (startable.length === 0) {
      return refusal(409, scenarios.retryModule.notRetryable.body);
    }
    const limit = attemptsOf(check);
    if (
      startable.some((document) => rerunOf(job, document.docId, check).attempt >= limit)
    ) {
      return refusal(409, {
        error: {
          ...scenarios.retryModule.notRetryable.body.error,
          code: "RETRY_LIMIT_REACHED",
          params: { limit },
        },
      });
    }
    job.reruns ??= {};
    for (const document of startable) {
      job.reruns[`${document.docId}:${check}`] = {
        ...rerunOf(job, document.docId, check),
        polls: 0,
        ...(body.referenceIds === undefined ? {} : { asking: body.referenceIds }),
      };
    }
    saveSessionState();
    return HttpResponse.json(statusBody(job, false), { status: 202 });
  }),

  /*
   * A search. The records are the contract's own, and what this adds is the one
   * thing an example cannot express: an answer that depends on the question.
   * A query none of the records match comes back empty, so "nothing found" is a
   * state the product can be walked into rather than one only a test has seen.
   */
  http.post("*/scout/search", async ({ request }) => {
    const body = (await request.json()) as { query?: string; verifyDoi?: boolean };
    const answer = scenarios.scoutSearch.results.body;
    const words = (body.query ?? "")
      .toLowerCase()
      .split(/\s+/)
      .filter((word) => word.length > 2);
    const results = answer.results
      .filter((record) => {
        const haystack = [record.title, record.venue ?? "", ...record.authors]
          .join(" ")
          .toLowerCase();
        return words.length === 0 || words.some((word) => haystack.includes(word));
      })
      // A search that did not ask for the DOI check reports no verified DOI,
      // as the server does: the field is present only when it was asked for.
      .map((record) => {
        if (body.verifyDoi === true) return record;
        const { doiVerified: _unasked, ...rest } = record as typeof record & {
          readonly doiVerified?: boolean;
        };
        return rest;
      });
    return HttpResponse.json(
      { ...answer, results },
      { headers: { "X-Request-Id": "req_mock" } },
    );
  }),

  // The thumb. It is answered and nothing is kept: the vote is the server's
  // business, and the mock exists to prove the call is made and carries a
  // result identifier rather than a query.
  http.post("*/scout/feedback", () => new HttpResponse(null, { status: 204 })),

  // The confirmation page of a receipt, asking what its signed token states.
  http.post("*/report/check-summary", async ({ request }) => {
    const body = (await request.json()) as { token?: unknown };
    if (typeof body.token !== "string" || body.token === "") {
      return refusal(400, scenarios.checkReportSummary.schemaInvalid.body);
    }
    return HttpResponse.json(checkSummaryOf(body.token), {
      headers: { "X-Request-Id": "req_mock" },
    });
  }),

  /*
   * The known venues. The contract's own two, and enough more after them that
   * the list has to be searched rather than read, as the real one does.
   *
   * A list that does not load is a state the card has to stand up to, so the
   * mock refuses when the tab's session storage asks it to. Clearing the flag
   * is what lets "Retry" succeed.
   */
  http.get("*/venues", () => {
    if (
      typeof window !== "undefined" &&
      window.sessionStorage.getItem("refscout_mock_venues") === "fail"
    ) {
      return refusal(500, scenarios.listVenues.unexpected.body);
    }
    const known = scenarios.listVenues.list.body.venues;
    return HttpResponse.json({
      venues: [
        ...known,
        ...moreVenues.filter((venue) => !known.some((k) => k.venueId === venue.venueId)),
      ],
    });
  }),

  /*
   * Requirements fetched from an address. The answer depends on the address,
   * so each of the four outcomes the card has to show can be walked into: a
   * page that would not load, one that did not answer in time, one that opened
   * with no requirements on it, and one that has them.
   */
  http.post("*/venues/fetch", async ({ request }) => {
    const body = (await request.json()) as { url?: string };
    const url = body.url ?? "";
    if (url.includes("unreadable")) {
      return refusal(502, scenarios.fetchVenueRequirements.unreadable.body);
    }
    if (url.includes("timeout")) {
      return refusal(504, scenarios.fetchVenueRequirements.timeout.body);
    }
    if (url.includes("front-page")) {
      return HttpResponse.json(scenarios.fetchVenueRequirements.notRequirements.body);
    }
    return HttpResponse.json(scenarios.fetchVenueRequirements.ready.body);
  }),

  http.get("*/entitlements", () => HttpResponse.json(entitlementsOf())),

  /*
   * The receiver of client events, and the one endpoint that has to answer a
   * request made while a tab is closing: no credentials, no CSRF token, and a
   * `text/plain` body, because anything else earns a preflight the browser has
   * no time left to make.
   *
   * A batch is answered with `202` and the switch that says whether to go on
   * collecting; a batch carrying a report somebody wrote is answered with an
   * identifier as well, and that identifier is what they quote to support.
   */
  http.post("*/client-events", async ({ request }) => {
    const body = (await request.json()) as { events?: { kind?: string }[] };
    const events = body.events ?? [];
    telemetry.push(...events);
    const wrote = events.some((event) => event.kind === "user_report");
    return HttpResponse.json(
      {
        ...scenarios.sendClientEvents.accepted.body,
        ...(wrote ? {} : { reportId: undefined }),
      },
      { status: 202 },
    );
  }),

  /*
   * The session, and the token every mutating request carries with it. An
   * anonymous principal is an ordinary answer: the product works signed out,
   * and only the paid checks do not.
   */
  http.get("*/auth/session", () =>
    HttpResponse.json(
      scenario === "anonymous"
        ? scenarios.getSession.anonymous.body
        : scenarios.getSession.signedIn.body,
    ),
  ),

  http.post("*/auth/logout", () => {
    setAccessScenario("anonymous");
    return new HttpResponse(null, { status: 204 });
  }),

  http.post("*/billing/checkout", () =>
    scenario === "anonymous"
      ? refusal(401, scenarios.startCheckout.authRequired.body)
      : HttpResponse.json({ url: billingUrl(scenarios.startCheckout.redirect.body.url) }),
  ),

  http.get("*/billing/portal", () =>
    scenario === "anonymous"
      ? refusal(401, scenarios.openBillingPortal.authRequired.body)
      : HttpResponse.json({
          url: billingUrl(scenarios.openBillingPortal.redirect.body.url),
        }),
  ),

  http.get("*/account/export", () =>
    scenario === "anonymous"
      ? refusal(401, scenarios.exportAccountData.authRequired.body)
      : HttpResponse.json(scenarios.exportAccountData.export.body),
  ),

  http.post("*/account/delete", () =>
    scenario === "anonymous"
      ? refusal(401, scenarios.deleteAccount.authRequired.body)
      : new HttpResponse(null, { status: 204 }),
  ),
];
