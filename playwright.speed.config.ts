import { defineConfig, devices } from "@playwright/test";

import base from "./playwright.config";

/**
 * How long the first screen takes to open, measured apart from the rest of the
 * suite. The other tests share the machine two at a time, and a time taken
 * beside them would be the time of the machine rather than of the page. So this
 * has a run of its own, with one worker and nothing next to it, and
 * `npm run verify` makes it last.
 */
export default defineConfig({
  ...base,
  testDir: "./e2e/speed",
  workers: 1,
  // A second attempt would be a second measurement, and the better of two is
  // not the number that was asked for.
  retries: 0,
  // Three series of openings on a slowed processor take about three minutes, and
  // this is what stops a page that hangs from holding up the whole run.
  timeout: 300_000,
  // No report of its own on CI: it would be written over the one the browser
  // tests have just left, and take their traces with it.
  reporter: process.env.CI ? "github" : "list",
  // Recording a trace takes time from the page being timed, so CI records none.
  use: { ...base.use, trace: process.env.CI ? "off" : "retain-on-failure" },
  projects: [{ name: "speed", use: { ...devices["Pixel 7"] } }],
});
