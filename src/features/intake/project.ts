import { extensionOf } from "@/lib/docs";
import { refuseBySize } from "@/lib/docs/limits";
import { type ProjectInfo } from "@/lib/domain";
import { track } from "@/lib/telemetry";
import { isParseFailure, readProjectOf, type ProjectAnswer } from "@/workers";

import { bytesOf, UnreadableFile } from "./file-bytes";
import { type RefusalNotice } from "./use-intake";

/** Whether any of the files is a project's archive to be opened first. */
export function holdsProject(files: readonly File[]): boolean {
  return files.some((file) => extensionOf(file.name) === "zip");
}

/**
 * Files as they enter the buffer, with every LaTeX project's archive replaced
 * by what it holds: the main file with its inclusions written in, and each
 * bibliography it names. The archive is opened in the parsers' worker; what
 * comes out is text, and from here it takes the same path as a `.tex` and a
 * `.bib` dropped side by side.
 */
export async function expandProjects(files: readonly File[]): Promise<{
  readonly files: readonly File[];
  readonly projects: ReadonlyMap<File, ProjectInfo>;
  /** The bibliography files each main file came with, out of its own archive. */
  readonly bibliographies: ReadonlyMap<File, readonly File[]>;
  readonly refusals: readonly RefusalNotice[];
}> {
  const out: File[] = [];
  const projects = new Map<File, ProjectInfo>();
  const bibliographies = new Map<File, readonly File[]>();
  const refusals: RefusalNotice[] = [];

  for (const file of files) {
    if (extensionOf(file.name) !== "zip") {
      out.push(file);
      continue;
    }
    const tooBig = refuseBySize(file.size);
    if (tooBig !== null) {
      refusals.push({ name: file.name, refusal: tooBig });
      continue;
    }
    let answer: ProjectAnswer;
    try {
      answer = await readProjectOf({ bytes: await bytesOf(file) });
    } catch (cause) {
      // Said like every other refusal: an archive that is dropped and leaves no
      // word behind looks like a drop that never happened.
      track("extract_failed", {
        code: `PARSE_FAILED:${whatFailed(cause)}`,
        context: { bytes: file.size },
      });
      refusals.push({ name: file.name, refusal: { code: "FILE_UNREADABLE" } });
      continue;
    }
    if (!answer.ok) {
      refusals.push({ name: file.name, refusal: answer.refusal });
      continue;
    }
    const { project } = answer;
    const main = new File([project.text], baseName(project.main), { type: "text/x-tex" });
    projects.set(main, {
      archive: file.name,
      main: project.main,
      joined: project.joined,
      missing: project.missing,
    });
    out.push(main);
    const own = project.bibliographies.map(
      (bibliography) =>
        new File([bibliography.text], baseName(bibliography.path), {
          type: "text/plain",
        }),
    );
    out.push(...own);
    bibliographies.set(main, own);
  }

  return { files: out, projects, bibliographies, refusals };
}

/** The file would not be handed over, or the worker opening it did not answer. */
function whatFailed(cause: unknown): string {
  if (cause instanceof UnreadableFile) return `FILE_UNREADABLE:${cause.reason}`;
  return isParseFailure(cause) ? cause.code : "WORKER_CRASHED";
}

function baseName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}
