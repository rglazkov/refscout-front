import { spawnSync } from "node:child_process";

/**
 * Re-records how long the first screen takes to open into `speed.json`, for the
 * kind of machine this runs on.
 *
 * Run by a person on an idle machine, in the change that made the page slower,
 * so that the new number lands in the diff of that change. A time over the
 * ceiling is refused, and the ceiling itself is never written from here.
 *
 *   npm run build && npm run speed:update
 */
const run = spawnSync(
  process.execPath,
  [
    "node_modules/@playwright/test/cli.js",
    "test",
    "--config",
    "playwright.speed.config.ts",
  ],
  { stdio: "inherit", env: { ...process.env, SPEED_RECORD: "1" } },
);
process.exit(run.status ?? 1);
