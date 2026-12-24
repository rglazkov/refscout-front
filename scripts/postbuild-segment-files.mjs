import { readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

/**
 * Puts the router's per-segment prefetch files where the router asks for them.
 *
 * The static export writes one small file per segment of every page, and the
 * client router fetches each by a flat name: the segment path with its slashes
 * turned into dots, `pricing/__next.$d$locale.pricing.__PAGE__.txt`. The export
 * builds that name from a path relative to its own folder and turns only `/`
 * into dots - so on Windows, where the relative path is written with `\`, the
 * name comes out as `__next.$d$locale\pricing\__PAGE__.txt` and the file lands
 * three folders deep. Every prefetch then answers 404, and a link pressed
 * before the page settles can leave the new page with nothing in its main
 * region.
 *
 * A build on Linux writes the flat names already and this step finds nothing
 * to move. On Windows it moves each nested file to the flat name next to the
 * folder it was written into, so a local build serves what a deployed one does.
 */
const OUT = "out";

/** Every folder the export made for a segment path: `__next.` with no extension. */
function segmentFolders(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (!entry.isDirectory()) return [];
    const path = join(dir, entry.name);
    if (entry.name.startsWith("__next.")) return [path];
    if (entry.name === "_next") return [];
    return segmentFolders(path);
  });
}

function filesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

let moved = 0;
for (const folder of segmentFolders(OUT)) {
  for (const file of filesUnder(folder)) {
    // `…/__next.$d$locale/pricing/__PAGE__.txt` -> `…/__next.$d$locale.pricing.__PAGE__.txt`
    const flat = `${folder}.${relative(folder, file).split(sep).join(".")}`;
    renameSync(file, flat);
    moved += 1;
  }
  if (statSync(folder).isDirectory()) rmSync(folder, { recursive: true, force: true });
}

console.log(
  moved === 0
    ? "Segment files: already at their flat names."
    : `Segment files: ${moved} moved to the flat names the router fetches.`,
);
