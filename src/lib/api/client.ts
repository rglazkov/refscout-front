import { type ZodType } from "zod";

import {
  type CheckSummary,
  type Entitlements,
  type JobStatus,
  type ModuleId,
  type ModuleResult,
  type OauthProvider,
  type ScoutAnswer,
  type ScoutVote,
  type Session,
  type SearchLimit,
  type SubmitJobRequest,
  type SubmitJobResult,
  type VenueProfile,
  type VenueRequirements,
} from "@/lib/domain";
import { track } from "@/lib/telemetry";
import { COMPRESS_ABOVE_BYTES, compressBody } from "@/workers";

import { requestArrived, requestFailed } from "@/lib/offline";

import { ApiError, NetworkError } from "./errors";
import { apiSourceToWaitFor } from "./source";
import {
  fromSubmitJobRequest,
  toEntitlements,
  toSession,
  toJobStatus,
  toModuleResult,
  toScoutAnswer,
  toCheckSummary,
  toSubmitJobResult,
  toVenueProfiles,
  toVenueRequirements,
} from "./mappers";
import {
  zApiError,
  zEntitlements,
  zExportAccountDataResponse,
  zRedirectUrl,
  zCheckReportSummaryResponse,
  zSessionResponse,
  zJobStatus,
  zModuleResult,
  zScoutResponse,
  zSubmitJobResponse,
  zVenueFetchResponse,
  zVenueListResponse,
} from "./schemas";

/**
 * The one module in the project that touches the network. Everything it hands
 * outwards is a domain type: the shape of someone else's JSON stops here.
 *
 * Which server answers is a switch rather than a branch in the code. The mock
 * is not a development-only version - it is a second source that stays in the
 * project, and both of them go through this same file, so no `if` about the
 * data source exists anywhere in the application.
 */
const ORIGIN = process.env.NEXT_PUBLIC_API_ORIGIN ?? "";

/** Two, and only for the case where there was no answer at all. */
const MAX_NETWORK_RETRIES = 2;

/**
 * How long the one request carrying the text may take. Fifty documents and
 * twelve million characters over the connection a person actually has is
 * minutes, not seconds, so this is a ceiling on a request that has stopped
 * rather than a limit on one that is working. Everything else answers quickly
 * and gets the shorter figure.
 */
const SUBMIT_TIMEOUT_MS = 10 * 60_000;

const REQUEST_TIMEOUT_MS = 60_000;

/**
 * How long to wait before repeating. Three requests in the same millisecond are
 * not a retry policy: the case being retried is a connection that was not there,
 * and the thing most likely to fix it is a moment passing. The jitter is what
 * stops every tab that lost the same wi-fi from coming back at the same instant.
 */
function backoffMs(attempt: number): number {
  return 300 * 2 ** (attempt - 1) + Math.random() * 200;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let csrfToken: string | null = null;

/** Set from the session answer once sessions exist. */
export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

type Options = {
  readonly signal?: AbortSignal;
  /**
   * One key per intention, minted by the store and passed in. It is never
   * created here: a key born inside the request function is a new key on every
   * retry, and the protection disappears exactly where it exists to work.
   */
  readonly idempotencyKey?: string;
};

type Requested = {
  readonly path: string;
  readonly method: "GET" | "POST" | "DELETE";
  readonly body?: unknown;
  readonly jobToken?: string;
  /**
   * Whether this body is compressed before it goes. It is true for exactly one
   * request - the one carrying the documents - because it is the only one big
   * enough for the compression to be worth its own worker.
   */
  readonly compressed?: boolean;
  readonly timeoutMs?: number;
} & Options;

/**
 * Waits until the data source is in control of the tab, on the request's own
 * clocks.
 *
 * This is where the waiting for the mock happens, rather than before the screen
 * is drawn: a request that left earlier would go to the real address, but a
 * screen that waited showed nothing at all for as long as the mock took to
 * start - and starting it means registering a service worker, which takes as
 * long as the browser takes. "Stop" and the request's ceiling reach this wait
 * as they reach the request, so a mock that never starts costs a request its
 * ceiling and nothing more. A mock that fails to start is not waited on: the
 * request goes, and meets whatever is at the address, as it would with no
 * network.
 */
function inControl(source: Promise<void>, signal: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason as Error);
      return;
    }
    const onAbort = (): void => reject(signal.reason as Error);
    signal.addEventListener("abort", onAbort, { once: true });
    void source
      .catch(() => undefined)
      .then(() => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      });
  });
}

async function send(requested: Requested): Promise<Response> {
  const headers = new Headers({ Accept: "application/json" });
  if (requested.body !== undefined) headers.set("Content-Type", "application/json");
  if (requested.idempotencyKey !== undefined) {
    headers.set("Idempotency-Key", requested.idempotencyKey);
  }
  if (requested.jobToken !== undefined) headers.set("X-Job-Token", requested.jobToken);
  if (csrfToken !== null && requested.method !== "GET") {
    headers.set("X-CSRF-Token", csrfToken);
  }

  // Awaited only when there is something to wait for. A request that needs no
  // compression must leave in the tick it was made in: cancelling it a line
  // later has to cancel a request that is in flight, not prevent one that had
  // not gone yet.
  const prepared = bodyOf(requested, headers);
  const body = prepared instanceof Promise ? await prepared : prepared;

  /*
   * Two clocks, and the request stops on whichever comes first: the caller's
   * cancellation and a ceiling of our own. Without the second, a body that
   * stalls half-sent leaves the screen at "sending" for as long as the tab is
   * open, and on how many megabytes a real connection gives up is a question
   * only a real stand answers.
   */
  const timeout = AbortSignal.timeout(requested.timeoutMs ?? REQUEST_TIMEOUT_MS);
  const signal =
    requested.signal === undefined
      ? timeout
      : AbortSignal.any([requested.signal, timeout]);

  const source = apiSourceToWaitFor();
  if (source !== null) await inControl(source, signal);

  const init: RequestInit = {
    method: requested.method,
    headers,
    // The API lives on another origin, and the session cookie has to travel
    // with the request.
    credentials: "include",
    signal,
    ...(body === undefined ? {} : { body }),
  };

  let lastError: unknown;
  const attempts = repeatable(requested) ? MAX_NETWORK_RETRIES : 0;
  for (let attempt = 0; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(`${ORIGIN}${requested.path}`, init);
      // It arrived, whatever the server then said about it. That is the fact
      // the offline banner is made of, and a refusal is not it.
      requestArrived();
      return response;
    } catch (cause) {
      // A cancelled request is not retried: otherwise cancelling stops being
      // cancelling. A request that ran out of time is not retried either - the
      // next attempt has the same distance to cover.
      if (signal.aborted) throw cause;
      lastError = cause;
      if (attempt < attempts) await wait(backoffMs(attempt + 1));
    }
  }
  // There was no answer at all, after every attempt this request was allowed.
  // It is a separate kind from a refusal: one says the server decided
  // something, the other says the browser never reached it, and the two are
  // fixed in different places.
  track("network_error", { code: "NETWORK_FAILED" });
  // The half of the connection flag that the browser cannot supply: a network
  // it believes in but that our server is not at the end of.
  requestFailed();
  throw new NetworkError(lastError);
}

/**
 * The bytes that go out, and the headers that describe them.
 *
 * `fetch` never compresses an outgoing body, and no request header asks it to,
 * so this is work the client does or it does not happen. It is done in a
 * worker, above roughly sixty-four kilobytes: below that the pass through the
 * compressor costs more than the bytes it saves.
 */
function bodyOf(
  requested: Requested,
  headers: Headers,
): BodyInit | undefined | Promise<BodyInit> {
  if (requested.body === undefined) return undefined;
  const json = JSON.stringify(requested.body);
  /*
   * Below the threshold the JSON goes as it is, and no worker is started - so
   * every request but a real submission leaves in the same tick it was made
   * in. Both forms are valid on this endpoint at any size, so the number is
   * ours alone and the server neither knows it nor depends on it.
   */
  if (requested.compressed !== true || json.length < COMPRESS_ABOVE_BYTES) return json;

  return compressBody(json).then(({ bytes, compressed }) => {
    if (compressed) headers.set("Content-Encoding", "gzip");
    return bytes as BodyInit;
  });
}

/**
 * Whether repeating this request is safe when no answer came back.
 *
 * "No answer" does not mean "not received": the request may have arrived and
 * the reply been lost, so a repeat has to be one the server can absorb twice.
 * A read is; a cancellation is, because cancelling a cancelled job is the same
 * cancellation; and a creation carrying an idempotency key is, because that is
 * exactly what the key is for. Nothing else is - repeating the fetch of a venue
 * would send the server after the same page again, and repeating a module retry
 * would spend a second of the three attempts the server allows without anyone
 * having asked for it.
 */
function repeatable(requested: Requested): boolean {
  if (requested.method === "GET" || requested.method === "DELETE") return true;
  return requested.idempotencyKey !== undefined;
}

/**
 * Parses every answer instead of casting it. Unknown fields are dropped, a
 * missing required one breaks the request loudly and produces a `schema_error`
 * naming the address of the field - which is what nearly every "a null appeared
 * on screen" actually is.
 */
function parse<W>(schema: ZodType<W>, body: unknown, requestId: string, at: string): W {
  const parsed = schema.safeParse(body);
  if (parsed.success) return parsed.data;

  const field = parsed.error.issues[0]?.path.join(".") ?? "";
  track("schema_error", {
    code: `SCHEMA_MISMATCH:${at}${field === "" ? "" : `.${field}`}`,
  });
  throw new ApiError({
    code: "SCHEMA_INVALID",
    requestId,
    status: 200,
    ...(field === "" ? {} : { field }),
  });
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/**
 * A parsed answer together with the identifier of the request that brought it.
 * Almost nothing needs the second half - it is what a person quotes to support -
 * so it is handed out where it goes on screen and dropped everywhere else.
 */
type Answered<W> = { readonly body: W; readonly requestId: string };

/**
 * Turns a refusal into the one error type the screens know. Every refusal
 * carries the same envelope, so there is a single branch for a status the
 * client was not built to expect, and one that is not the envelope at all still
 * arrives as a code with a request identifier rather than as a parse failure.
 */
function refuse(response: Response, body: unknown, requestId: string): never {
  const failure = zApiError.safeParse(body);
  /*
   * Every refusal is reported, whatever the screen does about it afterwards.
   * The code travels as the path so that the enumeration in the telemetry
   * module stays closed and the server's dictionary is not copied into it to
   * drift; the status is a number and goes in the context.
   */
  track("api_error", {
    code: `API_REFUSED:${failure.success ? failure.data.error.code : "INTERNAL_ERROR"}`,
    context: { status: response.status },
    requestId: failure.success ? failure.data.error.requestId : requestId,
  });
  throw new ApiError(
    failure.success
      ? {
          code: failure.data.error.code,
          requestId: failure.data.error.requestId,
          status: response.status,
          ...(failure.data.error.params === undefined
            ? {}
            : { params: failure.data.error.params }),
          ...(failure.data.error.field === undefined
            ? {}
            : { field: failure.data.error.field }),
          ...(failure.data.error.retryAfterSec === undefined
            ? {}
            : { retryAfterSec: failure.data.error.retryAfterSec }),
        }
      : { code: "INTERNAL_ERROR", requestId, status: response.status },
  );
}

/**
 * A request whose success has no body worth reading - signing out, deleting an
 * account. A refusal still has to be raised: an account deletion that was
 * refused and reported as done is the worst possible pair of outcomes.
 */
async function callVoid(requested: Requested): Promise<void> {
  const response = await send(requested);
  if (response.ok) return;
  refuse(response, await readJson(response), response.headers.get("X-Request-Id") ?? "");
}

async function callWithId<W>(
  requested: Requested,
  schema: ZodType<W>,
  at: string,
): Promise<Answered<W>> {
  const response = await send(requested);
  const requestId = response.headers.get("X-Request-Id") ?? "";
  const body = await readJson(response);

  if (!response.ok) refuse(response, body, requestId);

  return { body: parse(schema, body, requestId, at), requestId };
}

async function call<W>(requested: Requested, schema: ZodType<W>, at: string): Promise<W> {
  return (await callWithId(requested, schema, at)).body;
}

export async function submitJob(
  request: SubmitJobRequest,
  options: Options & { readonly idempotencyKey: string },
): Promise<SubmitJobResult> {
  const wire = await call(
    {
      path: "/jobs",
      method: "POST",
      body: fromSubmitJobRequest(request),
      // The one request in the product that carries a manuscript.
      compressed: true,
      timeoutMs: SUBMIT_TIMEOUT_MS,
      idempotencyKey: options.idempotencyKey,
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    },
    zSubmitJobResponse,
    "submitJob",
  );
  return toSubmitJobResult(wire);
}

export async function getJob(
  jobId: string,
  jobToken: string,
  options: Options = {},
): Promise<JobStatus> {
  // The identifier of the answer travels with the state. A job that failed is
  // the one case a person writes to support about, and this is the line support
  // finds it by.
  const answered = await callWithId(
    {
      path: `/jobs/${encodeURIComponent(jobId)}`,
      method: "GET",
      jobToken,
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    },
    zJobStatus,
    "getJob",
  );
  return toJobStatus(answered.body, answered.requestId);
}

export async function cancelJob(jobId: string, jobToken: string): Promise<JobStatus> {
  const wire = await call(
    { path: `/jobs/${encodeURIComponent(jobId)}`, method: "DELETE", jobToken },
    zJobStatus,
    "cancelJob",
  );
  return toJobStatus(wire);
}

/**
 * Whether an address handed to us by the server is one we may send the job's
 * token to. It has to be a path on the API origin under this job, and nothing
 * else: `//elsewhere/x` is a protocol-relative URL, so on a deployment whose
 * API is its own origin it would be a request to somebody else's host carrying
 * `X-Job-Token` in the headers. The check is here rather than in the schema
 * because this is the module that makes the request.
 */
function isResultPath(resultRef: string): boolean {
  return (
    resultRef.startsWith("/jobs/") &&
    !resultRef.startsWith("//") &&
    !resultRef.includes("\\") &&
    !resultRef.includes("://")
  );
}

/**
 * The body of one module's work, fetched from the address the poll gave us.
 * `resultRef` is a path on the API origin, and it is used as it was given
 * rather than rebuilt from its parts.
 */
export async function getModuleResult(
  resultRef: string,
  jobToken: string,
  options: Options = {},
): Promise<ModuleResult> {
  if (!isResultPath(resultRef)) {
    track("schema_error", { code: "SCHEMA_MISMATCH:getJob.resultRef" });
    throw new ApiError({
      code: "SCHEMA_INVALID",
      requestId: "",
      status: 200,
      field: "resultRef",
    });
  }

  const answered = await callWithId(
    {
      path: resultRef,
      method: "GET",
      jobToken,
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    },
    zModuleResult,
    "getModuleResult",
  );
  return toModuleResult(answered.body, answered.requestId);
}

/**
 * A retry is an operation on the job that already exists: the text is not sent
 * again and no idempotency key takes part. `referenceIds` names the entries of
 * a bibliography to check again; without them the module takes everything it
 * left open.
 */
export async function retryModule(
  jobId: string,
  moduleId: ModuleId,
  jobToken: string,
  docIds?: readonly string[],
  referenceIds?: readonly string[],
): Promise<JobStatus> {
  const wire = await call(
    {
      path: `/jobs/${encodeURIComponent(jobId)}/modules/${moduleId}/retry`,
      method: "POST",
      jobToken,
      body: {
        ...(docIds === undefined ? {} : { docIds: [...docIds] }),
        ...(referenceIds === undefined ? {} : { referenceIds: [...referenceIds] }),
      },
    },
    zJobStatus,
    "retryModule",
  );
  return toJobStatus(wire);
}

/**
 * The venues the server keeps profiles of. The list is the same for everyone
 * and changes rarely, so it is asked for once in a session and kept in the
 * query cache.
 */
export async function listVenues(options: Options = {}): Promise<VenueProfile[]> {
  const wire = await call(
    {
      path: "/venues",
      method: "GET",
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    },
    zVenueListResponse,
    "listVenues",
  );
  return toVenueProfiles(wire);
}

/**
 * The one place where the server goes to the network on our behalf, and there
 * is a reason: a strict `connect-src` names our API alone, and someone else's
 * site sends no CORS headers. Only the address travels, and it is the address
 * the person typed.
 */
export async function fetchVenueRequirements(
  url: string,
  options: Options = {},
): Promise<VenueRequirements> {
  const wire = await call(
    {
      path: "/venues/fetch",
      method: "POST",
      body: { url },
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    },
    zVenueFetchResponse,
    "fetchVenueRequirements",
  );
  return toVenueRequirements(wire);
}

/**
 * A search. The query string is what leaves the browser, and it leaves on a
 * press rather than on a keystroke: sorting and filtering are done here over
 * the answer, so the request carries two options and no more - how many
 * records to bring, and whether to resolve the DOI of each one.
 */
export async function scoutSearch(
  query: string,
  limit: SearchLimit,
  verifyDoi: boolean,
  locale: string,
  options: Options = {},
): Promise<ScoutAnswer> {
  const wire = await call(
    {
      path: "/scout/search",
      method: "POST",
      body: { query, limit, verifyDoi, locale },
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    },
    zScoutResponse,
    "scoutSearch",
  );
  return toScoutAnswer(wire);
}

/**
 * The thumb on one result. It carries the identifier of the record and the
 * vote, and nothing else: what the person typed is theirs, and it is not sent
 * back to us as an opinion about the search.
 */
export async function scoutFeedback(resultId: string, vote: ScoutVote): Promise<void> {
  await send({
    path: "/scout/feedback",
    method: "POST",
    body: { resultId, vote },
  });
}

export async function getEntitlements(options: Options = {}): Promise<Entitlements> {
  const wire = await call(
    {
      path: "/entitlements",
      method: "GET",
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    },
    zEntitlements,
    "getEntitlements",
  );
  return toEntitlements(wire);
}

/**
 * Who is signed in, and the CSRF token for everything that follows. It is the
 * first call the application makes: an anonymous principal is an ordinary
 * answer, and the server issues an anonymous session cookie with it.
 *
 * The token is handed to the sender here rather than by the caller, because a
 * token fetched and not installed is a session that works until the first
 * mutating request and then stops with no explanation.
 */
export async function getSession(options: Options = {}): Promise<Session> {
  const wire = await call(
    {
      path: "/auth/session",
      method: "GET",
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    },
    zSessionResponse,
    "getSession",
  );
  const session = toSession(wire);
  setCsrfToken(session.csrfToken);
  return session;
}

/**
 * The address the browser is sent to in order to sign in. It is built rather
 * than fetched: the flow is a redirect to the provider and back to the server,
 * and every part of it - the PKCE challenge, the `state`, the allowlist of
 * redirect addresses - belongs to the server, which is the only party that can
 * verify any of it.
 *
 * `next` is where the person lands afterwards, and it is validated as a path on
 * this site. An unchecked return parameter is an open redirect, and an open
 * redirect on a sign-in address is the ready-made phishing page: a link that
 * genuinely starts at our domain and ends on somebody else's form.
 */
export function oauthStartUrl(provider: OauthProvider, next: string): string {
  return `${ORIGIN}/auth/oauth/${provider}/start?next=${encodeURIComponent(relativePath(next))}`;
}

/**
 * A path within this site, or `/`. Anything that could leave the site is
 * refused rather than repaired: `//evil.example` is a protocol-relative URL,
 * a backslash is read as a separator by some browsers, and a scheme needs no
 * host at all to leave.
 */
function relativePath(next: string): string {
  if (!next.startsWith("/")) return "/";
  if (next.startsWith("//") || next.includes("\\") || next.includes("://")) return "/";
  return next;
}

/** Ends the session on the server. What the browser kept is cleared by the caller. */
export async function signOut(): Promise<void> {
  try {
    await callVoid({ path: "/auth/logout", method: "POST" });
  } finally {
    // Whatever the server said, this browser stops carrying the token: the
    // session it belonged to is one the person has asked to end.
    setCsrfToken(null);
  }
}

/**
 * The address of the payment form. The card details are the provider's
 * business: this application has no field for them and never sees one.
 */
export async function startCheckout(plan: string): Promise<string> {
  const wire = await call(
    { path: "/billing/checkout", method: "POST", body: { plan } },
    zRedirectUrl,
    "startCheckout",
  );
  return wire.url;
}

/** The address of the provider's page for managing an existing subscription. */
export async function openBillingPortal(options: Options = {}): Promise<string> {
  const wire = await call(
    {
      path: "/billing/portal",
      method: "GET",
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    },
    zRedirectUrl,
    "openBillingPortal",
  );
  return wire.url;
}

/**
 * Everything the server holds about the person, as JSON. Its shape is the
 * server's to decide and it is handed on unread: parsing it into a type of ours
 * would mean a field the server started returning is a field the person's own
 * export silently loses.
 */
export async function exportAccountData(
  options: Options = {},
): Promise<Readonly<Record<string, unknown>>> {
  return await call(
    {
      path: "/account/export",
      method: "GET",
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    },
    zExportAccountDataResponse,
    "exportAccountData",
  );
}

/**
 * Asks what a verification report's signed link states. No session is needed:
 * the page asking is opened from the QR code on a printed report, in a browser
 * that may never have been here. The token is the report's own, read from the
 * page's address, and every outcome of the check - confirmed or not - is an
 * ordinary answer rather than an error.
 */
export async function checkReportSummary(
  token: string,
  options: Options = {},
): Promise<CheckSummary> {
  const wire = await call(
    {
      path: "/report/check-summary",
      method: "POST",
      body: { token },
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    },
    zCheckReportSummaryResponse,
    "checkReportSummary",
  );
  return toCheckSummary(wire);
}

/** Deletes the account on the server. The browser's own copies are a second act. */
export async function deleteAccount(): Promise<void> {
  await callVoid({ path: "/account/delete", method: "POST" });
}
