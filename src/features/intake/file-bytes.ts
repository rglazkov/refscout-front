import { ParseFailure } from "@/workers";

/**
 * How long to wait before asking for the same file again, in milliseconds. One
 * number per repeat, so the list is also how many repeats there are: less than
 * a second in all, which is short beside reading the document itself.
 */
const PAUSES_MS = [100, 600] as const;

/** A file the browser would not hand over, with the name of what it answered. */
export class UnreadableFile extends Error {
  /** The browser's own name for the refusal, such as `NotReadableError`. */
  readonly reason: string;

  constructor(cause: unknown) {
    super("the file could not be read", { cause });
    this.name = "UnreadableFile";
    this.reason = cause instanceof Error ? cause.name : "unknown";
  }
}

/**
 * The bytes of a file somebody brought, asked for more than once.
 *
 * A refusal here is often about the moment and not about the file: a virus
 * scanner or a sync client has it open, an editor is halfway through saving it,
 * the browser itself had nothing to read it into. Taking the first refusal for
 * the answer tells somebody their manuscript cannot be read when a second later
 * it can.
 *
 * A file that is no longer there is a fact and not a moment, so it is not asked
 * for again.
 */
export async function bytesOf(file: File, signal?: AbortSignal): Promise<Uint8Array> {
  for (let at = 0; ; at += 1) {
    if (signal?.aborted === true) throw new ParseFailure("CANCELLED");
    try {
      return new Uint8Array(await file.arrayBuffer());
    } catch (cause) {
      const pause = PAUSES_MS[at];
      const gone = cause instanceof Error && cause.name === "NotFoundError";
      if (pause === undefined || gone) throw new UnreadableFile(cause);
      await wait(pause, signal);
    }
  }
}

/** A pause that "Stop" ends at once; the caller looks at the signal after it. */
function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = (): void => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener("abort", done, { once: true });
  });
}
