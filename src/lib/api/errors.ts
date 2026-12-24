import { type Params } from "@/lib/domain";

/**
 * Every refusal the server can give carries the same envelope, so the client
 * has one branch for a status it was not built to expect. This is that branch,
 * in the domain's own terms: `wire` shapes do not leave lib/api, and an error
 * is something the screens have to render.
 */
export type ApiFailure = {
  readonly code: string;
  /** Names the log line a support conversation can be matched to. */
  readonly requestId: string;
  readonly status: number;
  readonly params?: Params;
  /** The JSON path of the field that failed validation. */
  readonly field?: string;
  readonly retryAfterSec?: number;
};

export class ApiError extends Error {
  readonly failure: ApiFailure;

  constructor(failure: ApiFailure) {
    super(`${failure.code} (${failure.requestId})`);
    this.name = "ApiError";
    this.failure = failure;
  }
}

/** No answer at all - a broken connection or a timeout. The only retryable case. */
export class NetworkError extends Error {
  constructor(cause: unknown) {
    super("The request did not reach the server");
    this.name = "NetworkError";
    this.cause = cause;
  }
}

/**
 * The codes the interface has a sentence for. A code that is not here is drawn
 * as the general refusal with a visible request identifier, so adding a code on
 * the server stays an additive change and does not break a released client.
 *
 * The list is checked against the contract by a test: a code the contract names
 * and the dictionary does not have is a person reading "something went wrong".
 */
export const errorCodes = [
  "SCHEMA_INVALID",
  "AUTH_REQUIRED",
  "ACCESS_CLOSED",
  "MODULE_DISABLED",
  "CSRF_INVALID",
  "JOB_NOT_FOUND",
  "MODULE_NOT_RETRYABLE",
  "RETRY_LIMIT_REACHED",
  "RESULT_NOT_READY",
  "RESULT_SUPERSEDED",
  "DOC_TOO_LARGE",
  "JOB_TOO_LARGE",
  "TOO_MANY_DOCUMENTS",
  "UNSUPPORTED_ENCODING",
  /*
   * The two the compressed body can be refused with. They are named here even
   * though no example in the contract carries one, because the failure they
   * describe happens on the largest submissions - the ones we least want to
   * answer with "something went wrong".
   */
  "BODY_TOO_LARGE",
  "BAD_COMPRESSION",
  "IDEMPOTENCY_KEY_REUSE",
  "RATE_LIMITED",
  "SERVICE_UNAVAILABLE",
  "INTERNAL_ERROR",
  "VENUE_FETCH_FAILED",
  "VENUE_FETCH_TIMEOUT",
  "VENUE_URL_INVALID",
] as const;

export type ErrorCode = (typeof errorCodes)[number];

export function isKnownErrorCode(code: string): code is ErrorCode {
  return (errorCodes as readonly string[]).includes(code);
}

/**
 * The one failure that is ours to name: no answer came at all. It is no code of
 * the server's, so it stands apart from the list, and it has a sentence of its
 * own, because "check your connection" is advice and "the server refused" would
 * be untrue.
 */
const NO_ANSWER = "NETWORK_FAILED";

/** The dictionary key the interface looks the phrase up under. */
export function messageKeyFor(code: string): string {
  return isKnownErrorCode(code) || code === NO_ANSWER
    ? `errors.codes.${code}`
    : "errors.unknown";
}
