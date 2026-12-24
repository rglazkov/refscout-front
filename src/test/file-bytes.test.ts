import { afterEach, describe, expect, it, vi } from "vitest";

import { bytesOf, UnreadableFile } from "@/features/intake/file-bytes";
import { acceptFile } from "@/features/intake/intake";
import { expandProjects } from "@/features/intake/project";
import { releaseAllSourceFiles } from "@/lib/docs";

/**
 * A browser that will not hand over a file.
 *
 * It happens for a moment - a scanner or a sync client has the file open - and
 * it happens for good, when the file has been moved. The first is read a moment
 * later and nobody hears about it; the second is said, with the browser's own
 * name for the refusal in the event we send.
 */
const track = vi.hoisted(() => vi.fn());
vi.mock("@/lib/telemetry", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  track,
}));

afterEach(() => {
  releaseAllSourceFiles();
  track.mockReset();
});

/** A file whose first answers are refusals, one per name given. */
function refusing(name: string, ...refusals: readonly string[]) {
  const file = new File(["abc"], name);
  const read = vi.spyOn(file, "arrayBuffer");
  for (const refusal of refusals) {
    read.mockRejectedValueOnce(new DOMException("refused", refusal));
  }
  return { file, read };
}

const NOT_NOW = "NotReadableError";

describe("asking for the bytes of a file", () => {
  it("reads a file refused for a moment", async () => {
    const { file, read } = refusing("paper.tex", NOT_NOW, NOT_NOW);
    expect(new TextDecoder().decode(await bytesOf(file))).toBe("abc");
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("gives up on a file that goes on being refused, and names the refusal", async () => {
    const { file, read } = refusing("paper.tex", NOT_NOW, NOT_NOW, NOT_NOW);
    const failure = await bytesOf(file).catch((cause: unknown) => cause);
    expect(failure).toBeInstanceOf(UnreadableFile);
    expect((failure as UnreadableFile).reason).toBe(NOT_NOW);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("asks once for a file that is no longer there", async () => {
    const { file, read } = refusing("paper.tex", "NotFoundError");
    await expect(bytesOf(file)).rejects.toBeInstanceOf(UnreadableFile);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("stops between attempts when the person stops it", async () => {
    const { file, read } = refusing("paper.tex", NOT_NOW);
    const controller = new AbortController();
    const reading = bytesOf(file, controller.signal);
    controller.abort();
    await expect(reading).rejects.toMatchObject({ code: "CANCELLED" });
    expect(read).toHaveBeenCalledTimes(1);
  });
});

describe("a file that is refused for good", () => {
  it("keeps its card, and the event names the refusal", async () => {
    const { file } = refusing("paper.tex", NOT_NOW, NOT_NOW, NOT_NOW);
    const result = await acceptFile(file, { bufferChars: 0 });
    expect(result).toMatchObject({
      ok: true,
      item: { extract: { state: "failed", errorCode: "FILE_UNREADABLE" } },
    });
    expect(track).toHaveBeenCalledWith("extract_failed", {
      code: `PARSE_FAILED:FILE_UNREADABLE:${NOT_NOW}`,
      context: { bytes: 3 },
    });
  });

  it("is said by name when it is a project's archive, and the rest go on", async () => {
    const { file } = refusing("thesis.zip", "NotFoundError");
    const notes = new File(["notes"], "notes.txt");
    const { files, refusals } = await expandProjects([file, notes]);
    expect(files).toEqual([notes]);
    expect(refusals).toEqual([
      { name: "thesis.zip", refusal: { code: "FILE_UNREADABLE" } },
    ]);
  });
});
